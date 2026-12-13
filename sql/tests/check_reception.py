"""Static shape checks; runtime assertions are in check_reception_runtime.mjs."""
from pathlib import Path
import unittest
from pglast import ast, parse_sql, parse_plpgsql
from pglast.stream import RawStream
class ReceptionTests(unittest.TestCase):
 @classmethod
 def setUpClass(cls):
  cls.source=(Path(__file__).resolve().parents[1]/'05_recepcion_transaccional.sql').read_text(encoding='utf8')
  cls.nodes=[n.stmt for n in parse_sql(cls.source)]
 def test_sql_and_function_bodies_parse(self):
  functions=[n for n in self.nodes if isinstance(n,ast.CreateFunctionStmt)]
  self.assertEqual(len(functions),5)
  for n in functions:parse_plpgsql(RawStream()(n)+';')
  for n in self.nodes:
   if isinstance(n,ast.DoStmt):
    body=next(o.arg.sval for o in n.args if o.defname=='as')
    parse_plpgsql('create function test_block() returns void language plpgsql as $$'+body+'$$;')
 def test_transaction_no_destructive_or_auth_data_statements(self):
  self.assertEqual([n.kind.name for n in self.nodes if isinstance(n,ast.TransactionStmt)],['TRANS_STMT_BEGIN','TRANS_STMT_COMMIT'])
  self.assertFalse(any(isinstance(n,(ast.DropStmt,ast.DeleteStmt,ast.InsertStmt,ast.UpdateStmt,ast.CreateStmt)) for n in self.nodes))
  self.assertNotIn('create or replace',self.source.lower())
 def test_definer_and_private_validators(self):
  self.assertEqual(self.source.lower().count('security definer'),1)
  self.assertEqual(self.source.lower().count("set search_path = ''"),5)
  self.assertIn('nobypassrls',self.source)
  self.assertIn('grant update (result)',self.source)
  self.assertIn('owner to work_tracking_receiver',self.source)
 def test_client_grants_remain_rpc_only(self):
  grants=[RawStream()(n).lower() for n in self.nodes if isinstance(n,ast.GrantStmt) and n.is_grant]
  client=[g for g in grants if g.endswith('to authenticated')]
  self.assertEqual(client,['grant execute on function public.receive_job (jsonb) to authenticated'])
  policies=[n for n in self.nodes if isinstance(n,ast.CreatePolicyStmt)]
  self.assertEqual(len(policies),16)
  self.assertTrue(all('to work_tracking_receiver' in RawStream()(p).lower() for p in policies))
 def test_grant_precedes_owner_transfer_and_membership_revocation(self):
  grant=self.source.index('grant execute on function public.receive_job(jsonb) to authenticated;')
  transfer=self.source.index('alter function public.receive_job(jsonb) owner to work_tracking_receiver;')
  revoke=self.source.index('revoke work_tracking_receiver from postgres;')
  self.assertLess(grant,transfer)
  self.assertLess(transfer,revoke)
 def test_canonical_unique_claim_before_effects(self):
  s=self.source
  self.assertIn("'contract_version',1,'request',r",s)
  self.assertIn('on conflict (business_id,actor_user_id,operation_type,operation_key) do nothing',s)
  self.assertLess(s.index("message='ACCESS_DENIED'"),s.index('insert into private.operation_receipts'))
  self.assertLess(s.index("'replayed',true"),s.index('insert into public.customers'))
  self.assertIn('set result=v_result',s)
if __name__=='__main__':unittest.main()
