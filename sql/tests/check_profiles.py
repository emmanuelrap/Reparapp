"""Static profile installer checks; no database connection or SQL execution."""

from pathlib import Path
import unittest

from pglast import ast, parse_plpgsql, parse_sql
from pglast.stream import RawStream


SQL_PATH = Path(__file__).resolve().parents[1] / "02_perfiles_acceso.sql"


def qualified(relation):
    return f"{relation.schemaname}.{relation.relname}"


def constraint(column, kind):
    return next(item for item in column.constraints if item.contype.name == kind)


class ProfileInstallerTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.sql = SQL_PATH.read_text(encoding="utf-8")
        cls.nodes = [raw.stmt for raw in parse_sql(cls.sql)]
        cls.table = next(node for node in cls.nodes if isinstance(node, ast.CreateStmt))
        cls.columns = {
            item.colname: item for item in cls.table.tableElts
            if isinstance(item, ast.ColumnDef)
        }
        cls.blocks = [node for node in cls.nodes if isinstance(node, ast.DoStmt)]
        cls.bodies = [
            next(option.arg.sval for option in block.args if option.defname == "as")
            for block in cls.blocks
        ]

    def test_transaction_and_preflight_before_creation(self):
        transactions = [node.kind.name for node in self.nodes if isinstance(node, ast.TransactionStmt)]
        self.assertEqual(transactions, ["TRANS_STMT_BEGIN", "TRANS_STMT_COMMIT"])
        self.assertIsInstance(self.nodes[0], ast.TransactionStmt)
        self.assertIsInstance(self.nodes[3], ast.DoStmt)
        self.assertIsInstance(self.nodes[-2], ast.TransactionStmt)
        self.assertIsInstance(self.nodes[-1], ast.SelectStmt)
        for prerequisite in ("auth.users", "auth.uid()", "public.business_members", "public.profiles"):
            self.assertIn(prerequisite, self.bodies[0])
        self.assertIn("already exists", self.bodies[0])
        self.assertIn("has_schema_privilege('authenticated', 'public', 'USAGE')", self.bodies[0])

    def test_sql_and_procedural_syntax(self):
        self.assertEqual(len(self.blocks), 2)
        for body in self.bodies:
            parse_plpgsql("CREATE FUNCTION static_check() RETURNS void LANGUAGE plpgsql AS $body$" + body + "$body$;")

    def test_exact_profile_columns_without_credentials_or_global_role(self):
        tables = [node for node in self.nodes if isinstance(node, ast.CreateStmt)]
        self.assertEqual(len(tables), 1)
        self.assertEqual(qualified(self.table.relation), "public.profiles")
        self.assertFalse(self.table.if_not_exists)
        self.assertEqual(set(self.columns), {"id", "name", "username", "created_at", "updated_at"})
        types = {name: column.typeName.names[-1].sval for name, column in self.columns.items()}
        self.assertEqual(types, {
            "id": "uuid", "name": "text", "username": "text",
            "created_at": "timestamptz", "updated_at": "timestamptz",
        })

    def test_auth_identity_is_reused_and_deletion_restricted(self):
        column = self.columns["id"]
        constraint(column, "CONSTR_PRIMARY")
        self.assertFalse(any(item.contype.name == "CONSTR_DEFAULT" for item in column.constraints))
        fk = constraint(column, "CONSTR_FOREIGN")
        self.assertEqual(qualified(fk.pktable), "auth.users")
        self.assertEqual([part.sval for part in fk.pk_attrs], ["id"])
        self.assertEqual(fk.fk_del_action, "r")

    def test_required_name_optional_unique_username_and_timestamps(self):
        constraint(self.columns["name"], "CONSTR_NOTNULL")
        name_check = RawStream()(constraint(self.columns["name"], "CONSTR_CHECK").raw_expr)
        self.assertIn("btrim(name)", name_check)
        self.assertIn("[^[:space:]]", name_check)
        self.assertIn("BETWEEN 1 AND 200", name_check)
        username = self.columns["username"]
        self.assertFalse(any(item.contype.name == "CONSTR_NOTNULL" for item in username.constraints))
        username_check = RawStream()(constraint(username, "CONSTR_CHECK").raw_expr)
        self.assertIn("username IS NULL", username_check)
        self.assertIn("BETWEEN 3 AND 40", username_check)
        self.assertIn("^[a-z0-9][a-z0-9_.-]{2,39}$", username_check)
        unique = next(item for item in self.table.tableElts if isinstance(item, ast.Constraint))
        self.assertEqual(unique.contype.name, "CONSTR_UNIQUE")
        self.assertEqual([key.sval for key in unique.keys], ["username"])
        for name in ("created_at", "updated_at"):
            constraint(self.columns[name], "CONSTR_NOTNULL")
            default = constraint(self.columns[name], "CONSTR_DEFAULT")
            self.assertEqual(RawStream()(default.raw_expr), "pg_catalog.now()")

    def test_rls_select_only_for_own_auth_id(self):
        alterations = [node for node in self.nodes if isinstance(node, ast.AlterTableStmt)]
        self.assertEqual(len(alterations), 1)
        self.assertEqual(qualified(alterations[0].relation), "public.profiles")
        self.assertEqual([cmd.subtype.name for cmd in alterations[0].cmds], ["AT_EnableRowSecurity"])
        policies = [node for node in self.nodes if isinstance(node, ast.CreatePolicyStmt)]
        self.assertEqual(len(policies), 1)
        policy = policies[0]
        self.assertEqual(qualified(policy.table), "public.profiles")
        self.assertEqual(policy.cmd_name, "select")
        self.assertEqual([role.rolename for role in policy.roles], ["authenticated"])
        self.assertTrue(policy.permissive)
        self.assertEqual(RawStream()(policy.qual), "id = (SELECT auth.uid())")
        self.assertIsNone(policy.with_check)

    def test_explicit_minimal_grants_only_on_new_table(self):
        grants = [node for node in self.nodes if isinstance(node, ast.GrantStmt)]
        self.assertEqual(len(grants), 2)
        revoke, grant = grants
        self.assertFalse(revoke.is_grant)
        self.assertIsNone(revoke.privileges)
        self.assertEqual({role.rolename or "public" for role in revoke.grantees},
                         {"public", "anon", "authenticated", "service_role"})
        self.assertTrue(grant.is_grant)
        self.assertFalse(grant.grant_option)
        self.assertEqual([role.rolename for role in grant.grantees], ["authenticated"])
        self.assertEqual([priv.priv_name for priv in grant.privileges], ["select"])
        for node in grants:
            self.assertEqual(node.objtype.name, "OBJECT_TABLE")
            self.assertEqual([qualified(obj) for obj in node.objects], ["public.profiles"])

    def test_no_auth_or_existing_schema_mutations_or_provisioning(self):
        allowed = (ast.TransactionStmt, ast.VariableSetStmt, ast.DoStmt,
                   ast.CreateStmt, ast.AlterTableStmt, ast.GrantStmt,
                   ast.CreatePolicyStmt, ast.SelectStmt)
        self.assertTrue(all(isinstance(node, allowed) for node in self.nodes))
        # Inspect statements inside anonymous blocks too, not only top-level SQL.
        for body in self.bodies:
            for forbidden in ("insert into", "update public.", "delete from",
                              "alter ", "create ", "drop ", "execute "):
                self.assertNotIn(forbidden, body.lower())

    def test_catalog_assertions_before_commit_and_diagnostic_after(self):
        self.assertIsInstance(self.nodes[-3], ast.DoStmt)
        for assertion in ("relrowsecurity", "has_table_privilege", "pg_policy",
                          "polcmd = 'r'", "polroles = array", "raise exception"):
            self.assertIn(assertion, self.bodies[1])
        diagnostic = RawStream()(self.nodes[-1])
        self.assertIn("relation.relname = 'profiles'", diagnostic)
        self.assertIn("namespace.nspname = 'public'", diagnostic)
        for flag in ("row_security", "authenticated_select", "anon_any_access", "authenticated_write"):
            self.assertIn(flag, diagnostic)


if __name__ == "__main__":
    unittest.main(verbosity=2)
