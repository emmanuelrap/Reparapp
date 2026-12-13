"""Static checks for the one-file administrative installer; no database calls."""

from pathlib import Path
import unittest

from pglast import ast, parse_plpgsql, parse_sql
from pglast.stream import RawStream


ROOT = Path(__file__).resolve().parents[1]


def nodes(file):
    return [raw.stmt for raw in parse_sql((ROOT / file).read_text(encoding="utf-8"))]


def qualified(relation):
    return f"{relation.schemaname}.{relation.relname}"


class UnifiedInstallerTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.nodes = nodes("00_base_unificada.sql")
        cls.originals = nodes("01_base_acceso_recepcion.sql") + nodes("02_perfiles_acceso.sql")
        cls.blocks = [node for node in cls.nodes if isinstance(node, ast.DoStmt)]
        cls.bodies = [next(option.arg.sval for option in node.args if option.defname == "as")
                      for node in cls.blocks]

    def test_single_transaction_with_preflight_and_final_diagnostic(self):
        self.assertEqual([n.kind.name for n in self.nodes if isinstance(n, ast.TransactionStmt)],
                         ["TRANS_STMT_BEGIN", "TRANS_STMT_COMMIT"])
        self.assertIsInstance(self.nodes[0], ast.TransactionStmt)
        self.assertIsInstance(self.nodes[3], ast.DoStmt)
        self.assertIsInstance(self.nodes[-3], ast.DoStmt)
        self.assertIsInstance(self.nodes[-2], ast.TransactionStmt)
        self.assertIsInstance(self.nodes[-1], ast.SelectStmt)
        self.assertIn("'profiles'", self.bodies[0])
        self.assertIn("already exists", self.bodies[0])
        self.assertIn("nspname = 'private'", self.bodies[0])

    def test_all_nine_tables_match_original_contracts(self):
        def tables(statements):
            return {qualified(n.relation): RawStream()(n) for n in statements
                    if isinstance(n, ast.CreateStmt)}
        actual = tables(self.nodes)
        self.assertEqual(len(actual), 9)
        self.assertEqual(actual, tables(self.originals))
        self.assertFalse(any(n.if_not_exists for n in self.nodes if isinstance(n, ast.CreateStmt)))
        self.assertEqual([RawStream()(n) for n in self.nodes if isinstance(n, ast.IndexStmt)],
                         [RawStream()(n) for n in self.originals if isinstance(n, ast.IndexStmt)])

    def test_no_rls_policy_grant_or_other_mutation_statements(self):
        allowed = (ast.TransactionStmt, ast.VariableSetStmt, ast.DoStmt,
                   ast.CreateSchemaStmt, ast.CreateFunctionStmt, ast.CreateStmt,
                   ast.IndexStmt, ast.GrantStmt, ast.SelectStmt)
        self.assertTrue(all(isinstance(n, allowed) for n in self.nodes))
        self.assertFalse(any(n.is_grant for n in self.nodes if isinstance(n, ast.GrantStmt)))
        for body in self.bodies:
            for forbidden in ("insert into", "delete from", "update public.", "alter ",
                              "create ", "drop ", "execute "):
                self.assertNotIn(forbidden, body.lower())

    def test_api_roles_revoked_on_every_new_table(self):
        revokes = [n for n in self.nodes if isinstance(n, ast.GrantStmt)]
        table_revoke = next(n for n in revokes if n.objtype.name == "OBJECT_TABLE")
        self.assertIsNone(table_revoke.privileges)
        self.assertEqual({qualified(obj) for obj in table_revoke.objects},
                         {qualified(n.relation) for n in self.nodes if isinstance(n, ast.CreateStmt)})
        for revoke in revokes:
            self.assertFalse(revoke.is_grant)
            self.assertEqual({role.rolename or "public" for role in revoke.grantees},
                             {"public", "anon", "authenticated", "service_role"})
        self.assertEqual({n.objtype.name for n in revokes},
                         {"OBJECT_TABLE", "OBJECT_SCHEMA", "OBJECT_FUNCTION"})
        for text in ("has_table_privilege", "has_any_column_privilege", "has_function_privilege",
                     "has_schema_privilege", "'anon', 'authenticated', 'service_role'", "raise exception"):
            self.assertIn(text, self.bodies[1])

    def test_procedural_blocks_and_internal_function_parse(self):
        self.assertEqual(len(self.blocks), 2)
        for body in self.bodies:
            parse_plpgsql("CREATE FUNCTION static_check() RETURNS void LANGUAGE plpgsql AS $body$" + body + "$body$;")
        funcs = [n for n in self.nodes if isinstance(n, ast.CreateFunctionStmt)]
        self.assertEqual(len(funcs), 1)
        self.assertEqual(RawStream()(funcs[0]),
                         RawStream()(next(n for n in self.originals if isinstance(n, ast.CreateFunctionStmt))))
        body = next(opt.arg[0].sval for opt in funcs[0].options if opt.defname == "as")
        parse_sql(body)

    def test_diagnostic_covers_profiles_and_closed_api_roles(self):
        diagnostic = RawStream()(self.nodes[-1])
        for token in ("profiles", "operation_receipts", "anon_any_access",
                      "authenticated_any_access", "service_role_any_access"):
            self.assertIn(token, diagnostic)


if __name__ == "__main__":
    unittest.main(verbosity=2)
