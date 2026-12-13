"""Static boundaries for incremental service editor. Runtime owns effect proof."""
from pathlib import Path
import unittest
from pglast import ast,parse_sql,parse_plpgsql
class ServiceEditChecks(unittest.TestCase):
 @classmethod
 def setUpClass(cls):
  cls.source=(Path(__file__).resolve().parents[1]/'10_editar_realizar_servicios.sql').read_text(encoding='utf-8');cls.nodes=[n.stmt for n in parse_sql(cls.source)]
 def test_transaction_and_blocks(self):
  self.assertEqual([n.kind.name for n in self.nodes if isinstance(n,ast.TransactionStmt)],['TRANS_STMT_BEGIN','TRANS_STMT_COMMIT'])
  for n in self.nodes:
   if isinstance(n,ast.DoStmt):parse_plpgsql('create function test_block() returns void language plpgsql as $$'+next(o.arg.sval for o in n.args if o.defname=='as')+'$$;')
 def test_does_not_replace_prior_rpc_or_seed(self):
  self.assertFalse(any(isinstance(n,(ast.DropStmt,ast.DeleteStmt,ast.InsertStmt,ast.UpdateStmt)) for n in self.nodes))
  self.assertEqual([n.relation.relname for n in self.nodes if isinstance(n,ast.AlterTableStmt)],['job_items','service_edit_receipts'])
 def test_scope_version_and_audit(self):
  for part in ["current_item.item_version<>expected","message='VERSION_CONFLICT'","message='INVALID_TRANSITION'","'before',before_data","'action','service_updated'","if changed then",'where business_id=biz and job_id=job and id=item']:self.assertIn(part,self.source)
  self.assertLess(self.source.index('if reserved=0 then'),self.source.index("if state in ('delivered','cancelled')"))
 def test_limited_grants_and_order(self):
  self.assertIn('nologin noinherit nosuperuser nocreatedb nocreaterole noreplication nobypassrls',self.source)
  self.assertIn("security definer set search_path=''",self.source)
  self.assertLess(self.source.index('grant execute on function public.edit_job_service(jsonb) to authenticated'),self.source.index('alter function public.edit_job_service(jsonb) owner'))
  self.assertNotIn('grant usage on schema auth',self.source)
  self.assertIn('revoke work_tracking_service_editor from postgres',self.source)
if __name__=='__main__':unittest.main()
