"""Static SQL08 boundaries; runtime tests own persisted effects and permission proof."""
from pathlib import Path
import unittest
from pglast import ast, parse_sql, parse_plpgsql

class JobItemChecks(unittest.TestCase):
 @classmethod
 def setUpClass(cls):
  cls.source=(Path(__file__).resolve().parents[1]/'08_servicios_insumos.sql').read_text(encoding='utf-8')
  cls.nodes=[n.stmt for n in parse_sql(cls.source)]
 def test_transaction_and_blocks_parse(self):
  self.assertEqual([n.kind.name for n in self.nodes if isinstance(n,ast.TransactionStmt)],['TRANS_STMT_BEGIN','TRANS_STMT_COMMIT'])
  for n in self.nodes:
   if isinstance(n,ast.DoStmt):
    body=next(o.arg.sval for o in n.args if o.defname=='as')
    parse_plpgsql('create function test_block() returns void language plpgsql as $$'+body+'$$;')
 def test_no_legacy_ddl_or_seeds(self):
  self.assertFalse(any(isinstance(n,(ast.DropStmt,ast.DeleteStmt,ast.InsertStmt,ast.UpdateStmt)) for n in self.nodes))
  altered=[n.relation.relname for n in self.nodes if isinstance(n,ast.AlterTableStmt)]
  self.assertEqual(set(altered),{'service_templates','job_items','job_item_receipts'})
 def test_fk_and_quantized_values(self):
  for value in ['foreign key(business_id,job_id) references public.jobs(business_id,id)',
   'foreign key(business_id,service_template_id) references public.service_templates(business_id,id)',
   'quantity_milli integer','unit_price_cents bigint','purchase_cost_cents bigint']:
   self.assertIn(value,self.source)
 def test_limited_owner_and_grant_order(self):
  self.assertIn('nologin noinherit nosuperuser nocreatedb nocreaterole noreplication nobypassrls',self.source)
  self.assertIn("language plpgsql security definer set search_path=''",self.source)
  self.assertLess(self.source.index('grant execute on function public.add_job_item(jsonb) to authenticated;'),self.source.index('alter function public.add_job_item(jsonb) owner'))
  self.assertIn('revoke work_tracking_items from postgres;',self.source)
  self.assertNotIn('grant usage on schema auth',self.source)
 def test_receipt_before_job_state_and_no_direct_api_writes(self):
  self.assertLess(self.source.index('if reserved=0 then'),self.source.index("if state in ('delivered','cancelled')"))
  self.assertIn('grant select on public.service_templates,public.job_items to authenticated;',self.source)
  self.assertIn('revoke all on public.service_templates,public.job_items,private.job_item_receipts from public,anon,authenticated,service_role;',self.source)
  self.assertIn('hash:=encode(sha256(convert_to(r::text',self.source)

if __name__=='__main__': unittest.main()
