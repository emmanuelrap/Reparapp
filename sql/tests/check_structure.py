"""Static PostgreSQL syntax/contract checks. Never connects to or executes in a DB."""

from pathlib import Path
import unittest

from pglast import ast, parse_plpgsql, parse_sql
from pglast.stream import RawStream


SQL_PATH = Path(__file__).resolve().parents[1] / "01_base_acceso_recepcion.sql"
PUBLIC_TABLES = {
    "public.businesses", "public.business_members", "public.customers",
    "public.vehicles", "public.jobs", "public.job_vehicle_details", "public.job_events",
}
TABLES = PUBLIC_TABLES | {"private.operation_receipts"}


def qualified(relation):
    return f"{relation.schemaname}.{relation.relname}"


def walk(value):
    if isinstance(value, dict):
        yield value
        for child in value.values():
            yield from walk(child)
    elif isinstance(value, (tuple, list)):
        for child in value:
            yield from walk(child)


class InstallerStructureTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.sql = SQL_PATH.read_text(encoding="utf-8")
        cls.nodes = [raw.stmt for raw in parse_sql(cls.sql)]
        cls.tables = {
            qualified(node.relation): node
            for node in cls.nodes if isinstance(node, ast.CreateStmt)
        }

    def test_exact_tables_and_no_silent_skip(self):
        self.assertEqual(set(self.tables), TABLES)
        self.assertTrue(all(not table.if_not_exists for table in self.tables.values()))

    def test_transaction_and_preflight_precede_ddl(self):
        transactions = [node.kind.name for node in self.nodes if isinstance(node, ast.TransactionStmt)]
        self.assertEqual(transactions, ["TRANS_STMT_BEGIN", "TRANS_STMT_COMMIT"])
        self.assertIsInstance(self.nodes[0], ast.TransactionStmt)
        self.assertIsInstance(self.nodes[3], ast.DoStmt)
        self.assertIsInstance(self.nodes[-2], ast.TransactionStmt)
        self.assertIsInstance(self.nodes[-1], ast.SelectStmt)
        self.assertIn("to_regclass('public.' || object_name)", self.nodes[3].args[0].arg.sval)
        self.assertIn("nspname = 'private'", self.nodes[3].args[0].arg.sval)

    def test_procedural_and_sql_function_bodies_parse(self):
        blocks = [node for node in self.nodes if isinstance(node, ast.DoStmt)]
        self.assertEqual(len(blocks), 2)
        for block in blocks:
            body = next(option.arg.sval for option in block.args if option.defname == "as")
            parse_plpgsql("CREATE FUNCTION static_check() RETURNS void LANGUAGE plpgsql AS $body$" + body + "$body$;")
        functions = [node for node in self.nodes if isinstance(node, ast.CreateFunctionStmt)]
        self.assertEqual(len(functions), 1)
        function = functions[0]
        self.assertEqual([part.sval for part in function.funcname], ["private", "is_known_timezone"])
        self.assertFalse(function.replace)
        self.assertFalse(next(option.arg.boolval for option in function.options if option.defname == "security"))
        body = next(option.arg[0].sval for option in function.options if option.defname == "as")
        self.assertIsInstance(parse_sql(body)[0].stmt, ast.SelectStmt)

    def test_all_tables_enable_rls(self):
        alterations = [node for node in self.nodes if isinstance(node, ast.AlterTableStmt)]
        self.assertEqual({qualified(node.relation) for node in alterations}, TABLES)
        self.assertEqual(len(alterations), 8)
        self.assertTrue(all(len(node.cmds) == 1 and node.cmds[0].subtype.name == "AT_EnableRowSecurity" for node in alterations))

    def test_only_public_select_is_granted(self):
        grants = [node for node in self.nodes if isinstance(node, ast.GrantStmt) and node.is_grant]
        self.assertEqual(len(grants), 1)
        grant = grants[0]
        self.assertEqual([privilege.priv_name.lower() for privilege in grant.privileges], ["select"])
        self.assertEqual([role.rolename for role in grant.grantees], ["authenticated"])
        self.assertEqual({qualified(relation) for relation in grant.objects}, PUBLIC_TABLES)
        self.assertFalse(grant.grant_option)
        revokes = [node for node in self.nodes if isinstance(node, ast.GrantStmt) and not node.is_grant and node.objtype.name == "OBJECT_TABLE"]
        self.assertEqual(len(revokes), 1)
        self.assertEqual({qualified(relation) for relation in revokes[0].objects}, TABLES)
        self.assertIsNone(revokes[0].privileges)  # ALL

    def test_read_policies_and_non_recursive_membership(self):
        policies = [node for node in self.nodes if isinstance(node, ast.CreatePolicyStmt)]
        self.assertEqual(len(policies), 7)
        self.assertEqual({qualified(node.table) for node in policies}, PUBLIC_TABLES)
        for policy in policies:
            self.assertEqual(policy.cmd_name, "select")
            self.assertEqual([role.rolename for role in policy.roles], ["authenticated"])
            self.assertIsNone(policy.with_check)
            expression = RawStream()(policy.qual)
            self.assertIn("auth.uid()", expression)
            self.assertIn("is_active", expression)
            ranges = [item for item in walk(policy.qual(skip_none=True)) if item.get("@") == "RangeVar"]
            if policy.table.relname == "business_members":
                self.assertEqual(ranges, [])
                self.assertIn("user_id", expression)
            else:
                self.assertEqual([(item["schemaname"], item["relname"]) for item in ranges], [("public", "business_members")])
                self.assertIn(f"{policy.table.relname}." + ("id" if policy.table.relname == "businesses" else "business_id"), expression)

    def test_composite_relationships_are_tenant_bound(self):
        expected = {
            "public.jobs": {("business_id", "customer_id", "public.customers")},
            "public.job_vehicle_details": {
                ("business_id", "job_id", "public.jobs"),
                ("business_id", "vehicle_id", "public.vehicles"),
            },
            "public.job_events": {("business_id", "job_id", "public.jobs")},
        }
        for name, relationships in expected.items():
            constraints = [item for item in self.tables[name].tableElts if isinstance(item, ast.Constraint) and item.contype.name == "CONSTR_FOREIGN"]
            self.assertEqual({(*[key.sval for key in item.fk_attrs], qualified(item.pktable)) for item in constraints}, relationships)
            self.assertTrue(all([key.sval for key in item.pk_attrs] == ["business_id", "id"] and item.fk_del_action == "r" for item in constraints))

    def test_versions_and_auth_foreign_keys_are_present(self):
        for name in ("public.customers", "public.vehicles", "public.jobs"):
            columns = {column.colname: column for column in self.tables[name].tableElts if isinstance(column, ast.ColumnDef)}
            self.assertIn("version > 0", RawStream()(columns["version"]))
            for actor in ("created_by", "updated_by"):
                constraints = columns[actor].constraints
                self.assertTrue(any(item.contype.name == "CONSTR_NOTNULL" for item in constraints))
                foreign = next(item for item in constraints if item.contype.name == "CONSTR_FOREIGN")
                self.assertEqual(qualified(foreign.pktable), "auth.users")
                self.assertEqual(foreign.fk_del_action, "r")

    def test_no_seed_reset_auth_mutation_or_extra_statement(self):
        allowed = {
            "TransactionStmt", "VariableSetStmt", "DoStmt", "CreateSchemaStmt",
            "GrantStmt", "CreateFunctionStmt", "CreateStmt", "IndexStmt",
            "AlterTableStmt", "CreatePolicyStmt", "SelectStmt",
        }
        self.assertTrue(all(type(node).__name__ in allowed for node in self.nodes))
        self.assertEqual(sum(isinstance(node, ast.IndexStmt) for node in self.nodes), 16)


if __name__ == "__main__":
    unittest.main(verbosity=2)
