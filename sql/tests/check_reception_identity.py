"""Static checks for the incremental identity repair; runtime proof is separate."""
from pathlib import Path
import unittest
from pglast import ast, parse_sql, parse_plpgsql
class IdentityRepairTests(unittest.TestCase):
 @classmethod
 def setUpClass(cls):
  cls.source=(Path(__file__).resolve().parents[1]/'06_reparar_identidad_recepcion.sql').read_text(encoding='utf8')
  cls.nodes=[n.stmt for n in parse_sql(cls.source)]
 def test_transaction_and_do_bodies_parse(self):
  self.assertEqual([n.kind.name for n in self.nodes if isinstance(n,ast.TransactionStmt)],['TRANS_STMT_BEGIN','TRANS_STMT_COMMIT'])
  for n in self.nodes:
   if isinstance(n,ast.DoStmt):
    body=next(o.arg.sval for o in n.args if o.defname=='as')
    parse_plpgsql('create function test_block() returns void language plpgsql as $$'+body+'$$;')
 def test_no_destructive_data_or_managed_auth_ddl(self):
  self.assertFalse(any(isinstance(n,(ast.DropStmt,ast.DeleteStmt,ast.InsertStmt,ast.UpdateStmt,ast.CreateStmt)) for n in self.nodes))
  self.assertNotIn('grant usage on schema auth',self.source.lower())
  self.assertNotIn('create function auth.',self.source.lower())
 def test_identity_is_invoker_and_subject_only(self):
  self.assertIn('security invoker',self.source)
  self.assertIn("set search_path = ''",self.source)
  self.assertIn("'request.jwt.claims'",self.source)
  self.assertNotIn('user_metadata',self.source)
  self.assertIn('from public, anon, authenticated, service_role',self.source)
 def test_patch_preserves_owner_and_checks_original_body(self):
  self.assertIn('f.proowner',self.source)
  self.assertIn('pg_catalog.sha256',self.source)
  self.assertIn('pg_catalog.pg_get_functiondef',self.source)
  self.assertNotIn('owner to postgres',self.source)
  self.assertLess(self.source.index('grant work_tracking_receiver to postgres;'),self.source.index('do $repair$'))
  self.assertGreater(self.source.index('revoke work_tracking_receiver from postgres;'),self.source.index('do $repair$'))
if __name__=='__main__':unittest.main()
