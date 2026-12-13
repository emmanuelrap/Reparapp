"""Static checks for development provisioning. No Auth or database calls."""

from pathlib import Path
import re
import unittest

from pglast import ast, parse_plpgsql, parse_sql
from pglast.stream import RawStream


class TestProvisionChecks(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        path = Path(__file__).resolve().parents[1] / "03_cuenta_prueba.sql"
        cls.sql = path.read_text(encoding="utf-8")
        cls.nodes = [raw.stmt for raw in parse_sql(cls.sql)]
        block = next(node for node in cls.nodes if isinstance(node, ast.DoStmt))
        cls.body = next(opt.arg.sval for opt in block.args if opt.defname == "as")

    def test_sql_and_procedural_block_parse(self):
        parse_plpgsql("CREATE FUNCTION static_check() RETURNS void LANGUAGE plpgsql AS $body$" + self.body + "$body$;")
        self.assertEqual([type(n).__name__ for n in self.nodes],
                         ["TransactionStmt", "VariableSetStmt", "VariableSetStmt",
                          "DoStmt", "TransactionStmt", "SelectStmt"])
        self.assertEqual([n.kind.name for n in self.nodes if isinstance(n, ast.TransactionStmt)],
                         ["TRANS_STMT_BEGIN", "TRANS_STMT_COMMIT"])

    def test_existing_confirmed_auth_identity_required_before_inserts(self):
        lower = self.body.lower()
        self.assertIn("into strict v_user_id, v_confirmed", lower)
        self.assertIn("email_confirmed_at is not null", lower)
        self.assertIn("for key share", lower)
        self.assertIn("when no_data_found", lower)
        self.assertIn("when too_many_rows", lower)
        self.assertLess(lower.index("if not v_confirmed"), lower.index("insert into"))
        for table in ("profiles", "businesses", "business_members"):
            self.assertIn(f"to_regclass('public.{table}')", lower)

    def test_only_three_domain_inserts_no_credentials_auth_writes_or_permissions(self):
        lower = self.body.lower()
        self.assertEqual(lower.count("insert into"), 3)
        for table in ("profiles", "businesses", "business_members"):
            self.assertIn(f"insert into public.{table}", lower)
        statements = re.sub(r"'(?:''|[^'])*'", "''", lower)
        for forbidden in ("password", "encrypted_password", "insert into auth.",
                          "update ", "delete from", "create ", "alter ", "grant ",
                          "revoke ", "execute ", "drop "):
            self.assertNotIn(forbidden, statements)

    def test_retry_does_not_overwrite_profiles_businesses_or_roles(self):
        lower = self.body.lower()
        self.assertEqual(lower.count("do nothing"), 3)
        self.assertIn("on conflict (business_id, user_id) do nothing", lower)
        self.assertEqual(lower.count("if not exists (select 1 from public."), 3)
        self.assertIn("role = 'owner' and is_active", lower)
        self.assertIn("nothing was overwritten", lower)
        self.assertIn("no role was changed", lower)

    def test_single_fixture_business_and_minimal_diagnostic(self):
        self.assertIn("v_business_id constant uuid", self.body)
        self.assertIn("America/Mazatlan", self.body)
        diagnostic = RawStream()(self.nodes[-1])
        for marker in ("member.role", "member.is_active", "business.id =", "propietario_prueba"):
            self.assertIn(marker, diagnostic)
        self.assertNotIn("auth.users", diagnostic)
        self.assertNotIn("password", diagnostic)


if __name__ == "__main__":
    unittest.main(verbosity=2)
