"""Static checks only; does not prove row isolation on a database."""
from pathlib import Path
import unittest
from pglast import ast, parse_sql, parse_plpgsql
from pglast.stream import RawStream

SOURCE = Path(__file__).resolve().parents[1] / '04_lectura_protegida.sql'
TABLES = {'profiles', 'business_members', 'businesses', 'customers', 'vehicles',
          'jobs', 'job_vehicle_details', 'job_events'}

class ReadAccessTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.source = SOURCE.read_text(encoding='utf-8')
        cls.nodes = [n.stmt for n in parse_sql(cls.source)]

    def test_transaction_and_plpgsql_preflight(self):
        transactions = [n.kind.name for n in self.nodes if isinstance(n, ast.TransactionStmt)]
        self.assertEqual(transactions, ['TRANS_STMT_BEGIN', 'TRANS_STMT_COMMIT'])
        self.assertEqual(sum(isinstance(n, ast.DoStmt) for n in self.nodes), 2)
        for node in self.nodes:
            if isinstance(node, ast.DoStmt):
                body = next(option.arg.sval for option in node.args if option.defname == 'as')
                parse_plpgsql('create function check_block() returns void language plpgsql as $$' + body + '$$;')
        self.assertIn('Policies already exist', self.source)
        self.assertIn('Existing API grants', self.source)

    def test_no_data_mutation_helpers_or_destructive_ddl(self):
        forbidden = (ast.InsertStmt, ast.UpdateStmt, ast.DeleteStmt, ast.DropStmt,
                     ast.CreateStmt, ast.CreateFunctionStmt, ast.CreateSchemaStmt)
        self.assertFalse(any(isinstance(n, forbidden) for n in self.nodes))
        self.assertNotIn('security definer', self.source.lower())

    def test_nine_tables_enable_rls_never_disable(self):
        alters = [n for n in self.nodes if isinstance(n, ast.AlterTableStmt)]
        self.assertEqual(len(alters), 9)
        self.assertEqual({n.relation.relname for n in alters}, TABLES | {'operation_receipts'})
        self.assertTrue(all('ENABLE ROW LEVEL SECURITY' in RawStream()(n) for n in alters))

    def test_only_authenticated_select_granted(self):
        grants = [n for n in self.nodes if isinstance(n, ast.GrantStmt)]
        self.assertEqual(len(grants), 1)
        text = RawStream()(grants[0])
        self.assertTrue(text.startswith('GRANT SELECT ON TABLE'))
        self.assertTrue(text.endswith('TO authenticated'))
        self.assertNotIn('private.', text)
        self.assertEqual({n.relname for n in grants[0].objects}, TABLES)

    def test_policies_are_read_only_nonrecursive_and_profile_gated(self):
        policies = [n for n in self.nodes if isinstance(n, ast.CreatePolicyStmt)]
        self.assertEqual(len(policies), 8)
        for policy in policies:
            text = RawStream()(policy)
            self.assertIn('for select to authenticated', text.lower())
            self.assertIn('auth.uid()', text)
            self.assertIsNone(policy.with_check)
            if policy.table.relname == 'business_members':
                self.assertNotIn('FROM', text)
                self.assertIn('is_active', text)
            elif policy.table.relname != 'profiles':
                self.assertIn('public.business_members', text)
                self.assertIn('public.profiles', text)
                self.assertIn('member.is_active', text)
        self.assertNotIn('USING (true)', self.source)

if __name__ == '__main__':
    unittest.main()
