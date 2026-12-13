"""Build SQL35 from exact installed SQL33/34 contracts; never execute remotely."""
from pathlib import Path
import re

root = Path(__file__).resolve().parents[1]

def function(file, name):
    text = (root / 'sql' / file).read_text(encoding='utf-8')
    match = re.search(r'create function ' + re.escape(name) + r'\([^;]*?as (?P<tag>\$\w+\$)(?P<body>.*?)\1;', text, re.S)
    assert match, name
    return match.group(0), match.group('body')

functions = []
for file, name in [('33_suscripciones_simuladas.sql', 'public.subscription_checkout'),
                   ('34_locales_cupos.sql', 'public.read_subscription_locations'),
                   ('34_locales_cupos.sql', 'public.write_subscription_location'),
                   ('34_locales_cupos.sql', 'private.enforce_worker_capacity')]:
    original, body = function(file, name)
    updated = original.replace('create function ', 'create or replace function ', 1)
    if name == 'public.subscription_checkout':
        updated = updated.replace('where l.account_id=acc;', 'where l.account_id=acc and l.closed_at is null;')
        updated = updated.replace("where l.account_id=acc and m.is_active", "where l.account_id=acc and l.closed_at is null and m.is_active")
    elif name == 'public.read_subscription_locations':
        updated = updated.replace('select count(*) into used from private.subscription_locations where account_id=acc;', 'select count(*) into used from private.subscription_locations where account_id=acc and closed_at is null;')
        updated = updated.replace('where l.account_id=acc;', 'where l.account_id=acc and l.closed_at is null;')
    elif name == 'public.write_subscription_location':
        updated = updated.replace('where account_id=acc)>=', 'where account_id=acc and closed_at is null)>=')
        updated = updated.replace('insert into private.subscription_locations values(target,acc);', 'insert into private.subscription_locations(business_id,account_id) values(target,acc);')
    else:
        updated = updated.replace(" if new.role<>'operator'", " if new.is_active then\n  perform pg_advisory_xact_lock(hashtextextended('subscription-location:'||new.business_id::text,0));\n  if exists(select 1 from private.subscription_locations where business_id=new.business_id and closed_at is not null) then raise exception using message='LOCATION_CLOSED';end if;\n end if;\n if new.role<>'operator'", 1)
    assert updated != original
    functions.append((name, body, updated))

preflight = '\n'.join(
    f" if replace((select prosrc from pg_proc where oid='{name}(jsonb)'::regprocedure),chr(13),'') is distinct from replace($baseline{i}${body.replace(chr(13), '')}$baseline{i}$,chr(13),'') then raise exception 'Installed contract changed: {name}';end if;"
    if name != 'private.enforce_worker_capacity' else
    f" if replace((select prosrc from pg_proc where oid='{name}()'::regprocedure),chr(13),'') is distinct from replace($baseline{i}${body.replace(chr(13), '')}$baseline{i}$,chr(13),'') then raise exception 'Installed contract changed: {name}';end if;"
    for i, (name, body, _) in enumerate(functions)
)
template = (root / 'sql' / 'templates' / 'location_lifecycle.sql').read_text(encoding='utf-8')
output = template.replace('-- BASELINE_GATES', preflight).replace('-- UPDATED_FUNCTIONS', '\n\n'.join(f[2] for f in functions))
(root / 'sql' / '35_cierre_reapertura_locales.sql').write_text(output, encoding='utf-8', newline='\n')
print('Generated SQL35; no database execution')
