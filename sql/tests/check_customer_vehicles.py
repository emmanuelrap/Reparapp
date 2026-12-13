"""Static migration boundaries; runtime proof is in check_reception_runtime.mjs."""
from pathlib import Path
import unittest
from pglast import ast, parse_sql, parse_plpgsql

class CustomerVehicleTests(unittest.TestCase):
 @classmethod
 def setUpClass(cls):
  cls.source=(Path(__file__).resolve().parents[1]/'07_vehiculos_por_cliente.sql').read_text(encoding='utf8')
  cls.nodes=[n.stmt for n in parse_sql(cls.source)]
 def test_sql_and_do_bodies_parse(self):
  self.assertEqual([n.kind.name for n in self.nodes if isinstance(n,ast.TransactionStmt)],['TRANS_STMT_BEGIN','TRANS_STMT_COMMIT'])
  for n in self.nodes:
   if isinstance(n,ast.DoStmt):
    body=next(o.arg.sval for o in n.args if o.defname=='as')
    parse_plpgsql('create function test_block() returns void language plpgsql as $$'+body+'$$;')
 def test_foreign_key_and_insert_relationship_are_same_tenant(self):
  self.assertIn('foreign key(business_id,customer_id) references public.customers(business_id,id)',self.source)
  self.assertIn('and v.customer_id=customer;',self.source)
  self.assertIn('business_id,customer_id,description',self.source)
 def test_legacy_backfill_is_unambiguous_and_history_unchanged(self):
  updates=[n for n in self.nodes if isinstance(n,ast.UpdateStmt)]
  self.assertEqual(len(updates),1)
  self.assertEqual(updates[0].relation.relname,'vehicles')
  self.assertEqual([t.name for t in updates[0].targetList],['customer_id'])
  self.assertIn('having count(distinct j.customer_id)=1',self.source)
  self.assertFalse(any(isinstance(n,(ast.DropStmt,ast.DeleteStmt,ast.InsertStmt)) for n in self.nodes))
 def test_options_view_invoker_and_only_select_for_client(self):
  self.assertIn('with(security_invoker=true)',self.source)
  self.assertIn('grant select on public.customer_vehicle_options to authenticated;',self.source)
  self.assertIn('revoke all on public.customer_vehicle_options from public,anon,authenticated,service_role;',self.source)
  self.assertNotIn('grant update',self.source)
 def test_rpc_original_hash_and_temporary_membership_are_guarded(self):
  self.assertIn('pg_catalog.sha256',self.source)
  self.assertIn('Expected reception after SQL 06',self.source)
  self.assertLess(self.source.index('grant work_tracking_receiver to postgres;'),self.source.index('do $rpc_patch$'))
  self.assertGreater(self.source.index('revoke work_tracking_receiver from postgres;'),self.source.index('do $rpc_patch$'))

if __name__=='__main__':unittest.main()
