"""SQL09 syntax/boundaries. Runtime harness verifies atomic effects and old replay."""
from pathlib import Path
import unittest
from pglast import ast, parse_sql, parse_plpgsql
class ReceptionServiceChecks(unittest.TestCase):
 @classmethod
 def setUpClass(cls):
  cls.source=(Path(__file__).resolve().parents[1]/'09_servicios_en_recepcion.sql').read_text(encoding='utf-8')
  cls.nodes=[n.stmt for n in parse_sql(cls.source)]
 def test_transaction_and_blocks(self):
  self.assertEqual([n.kind.name for n in self.nodes if isinstance(n,ast.TransactionStmt)],['TRANS_STMT_BEGIN','TRANS_STMT_COMMIT'])
  for n in self.nodes:
   if isinstance(n,ast.DoStmt):
    body=next(o.arg.sval for o in n.args if o.defname=='as')
    parse_plpgsql('create function test_block() returns void language plpgsql as $$'+body+'$$;')
 def test_only_backfills_execution_state(self):
  self.assertFalse(any(isinstance(n,(ast.DropStmt,ast.DeleteStmt,ast.InsertStmt)) for n in self.nodes))
  updates=[n for n in self.nodes if isinstance(n,ast.UpdateStmt)]
  self.assertEqual(len(updates),1);self.assertEqual(updates[0].relation.relname,'job_items')
  self.assertEqual([t.name for t in updates[0].targetList],['service_status'])
 def test_private_normalizer_and_old_hash_compatibility(self):
  self.assertIn("base:=private.receive_normalize(r-'requested_services')",self.source)
  self.assertIn('if jsonb_array_length(services)=0 then return base;',self.source)
  self.assertIn("language plpgsql security invoker set search_path=''",self.source)
  self.assertIn('revoke all on function private.receive_with_services(jsonb) from public,anon,authenticated,service_role;',self.source)
 def test_safe_patch_and_execution_boundary(self):
  self.assertIn('encode(sha256(convert_to',self.source)
  self.assertIn('Unexpected RPC',self.source)
  self.assertIn('revoke work_tracking_receiver,work_tracking_items from postgres;',self.source)
  self.assertIn("values(biz,job,'service','requested'",self.source)
  self.assertIn('requested_service_ids',self.source)
  self.assertNotIn('grant usage on schema auth',self.source)
if __name__=='__main__':unittest.main()
