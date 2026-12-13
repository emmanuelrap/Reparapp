"""Bundle syntax and exact source embedding; persisted effects have separate runtime checks."""
from pathlib import Path
import hashlib,re,unittest
from pglast import ast,parse_sql,parse_plpgsql
class BundleChecks(unittest.TestCase):
 @classmethod
 def setUpClass(cls):
  cls.root=Path(__file__).resolve().parents[1];cls.source=(cls.root/'08_10_actualizacion_unificada.sql').read_text(encoding='utf-8');cls.nodes=[n.stmt for n in parse_sql(cls.source)]
 def test_single_transaction_and_dispatch_syntax(self):
  self.assertEqual([n.kind.name for n in self.nodes if isinstance(n,ast.TransactionStmt)],['TRANS_STMT_BEGIN','TRANS_STMT_COMMIT'])
  for n in self.nodes:
   if isinstance(n,ast.DoStmt):parse_plpgsql('create function test_block() returns void language plpgsql as $$'+next(o.arg.sval for o in n.args if o.defname=='as')+'$$;')
 def test_exact_canonical_modules_not_rewritten(self):
  for number,name in [(8,'08_servicios_insumos.sql'),(9,'09_servicios_en_recepcion.sql'),(10,'10_editar_realizar_servicios.sql')]:
   text=(self.root/name).read_text(encoding='utf-8');body=text.split('\nbegin;',1)[1].split('\ncommit;',1)[0]
   embedded=re.search(r'execute \$install'+str(number)+r'\$\n([\s\S]*?)\n\$install'+str(number)+r'\$;',self.source).group(1)
   self.assertEqual(embedded,body);self.assertIn('SHA256 '+hashlib.sha256(text.encode()).hexdigest(),self.source)
 def test_known_state_and_privilege_guards(self):
  for text in ['Partial module sequence','Partial SQL08','Unrecognized installed RPC','Unexpected API permissions','Unexpected service receipt access','if not s8 then','if not s9 then','if not s10 then']:self.assertIn(text,self.source)
if __name__=='__main__':unittest.main()
