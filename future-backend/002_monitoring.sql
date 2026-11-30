-- FUTURE DESIGN DRAFT. Add per-operation RLS policies and partition automation before use.
begin;
create table monitoring_collectors (
  org_id uuid not null, id uuid default gen_random_uuid(), site_id uuid not null, label text not null,
  credential_ref text not null, heartbeat_at timestamptz, revoked_at timestamptz,
  primary key(org_id,id), foreign key(org_id,site_id) references sites
);
create table monitoring_profiles (
  org_id uuid references organizations, id uuid default gen_random_uuid(), name text not null,
  interval_seconds integer not null check(interval_seconds>0), policy jsonb not null,
  primary key(org_id,id)
);
create table monitoring_jobs (
  org_id uuid not null, id uuid default gen_random_uuid(), collector_id uuid not null, device_id uuid not null,
  profile_id uuid not null, scheduled_at timestamptz not null, leased_until timestamptz,
  primary key(org_id,id), foreign key(org_id,collector_id) references monitoring_collectors,
  foreign key(org_id,device_id) references devices, foreign key(org_id,profile_id) references monitoring_profiles
);
create index monitoring_jobs_queue on monitoring_jobs(org_id,collector_id,scheduled_at);
create table ingestion_batches (
  org_id uuid not null, collector_id uuid not null, batch_id uuid not null, accepted_at timestamptz not null default now(),
  primary key(org_id,collector_id,batch_id), foreign key(org_id,collector_id) references monitoring_collectors
);
create table metric_definitions (key text primary key, unit text not null);
create table metric_samples (
  org_id uuid not null, device_id uuid not null, metric text references metric_definitions, sample_at timestamptz,
  sample_value double precision not null, quality text not null,
  primary key(org_id,device_id,metric,sample_at), foreign key(org_id,device_id) references devices
) partition by range (sample_at);
create table metric_aggregates (
  org_id uuid not null, device_id uuid not null, metric text references metric_definitions, bucket_at timestamptz,
  minimum double precision, maximum double precision, total double precision, sample_count bigint not null check(sample_count>=0),
  primary key(org_id,device_id,metric,bucket_at), foreign key(org_id,device_id) references devices
);
create table availability_events (
  org_id uuid not null, device_id uuid not null, at timestamptz, state text not null,
  planned boolean not null default false, primary key(org_id,device_id,at),
  foreign key(org_id,device_id) references devices
);
create table alert_rules (
  org_id uuid references organizations, id uuid default gen_random_uuid(), name text not null, predicate jsonb not null,
  primary key(org_id,id)
);
create table alerts (
  org_id uuid not null, id uuid default gen_random_uuid(), rule_id uuid not null, device_id uuid not null,
  opened_at timestamptz not null, ended_at timestamptz, state text not null, revision bigint not null default 1,
  primary key(org_id,id), foreign key(org_id,rule_id) references alert_rules, foreign key(org_id,device_id) references devices
);
create unique index alerts_one_active on alerts(org_id,rule_id,device_id) where ended_at is null;
create table alert_events (
  org_id uuid not null, id uuid default gen_random_uuid(), alert_id uuid not null, at timestamptz not null,
  detail jsonb not null, primary key(org_id,id), foreign key(org_id,alert_id) references alerts
);
create table incidents (
  org_id uuid references organizations, id uuid default gen_random_uuid(), title text not null, state text not null,
  severity text not null, opened_at timestamptz not null, resolved_at timestamptz,
  owner_id uuid, primary key(org_id,id), foreign key(org_id,owner_id) references organization_members(org_id,user_id)
);
create table incident_alerts (
  org_id uuid not null, incident_id uuid not null, alert_id uuid not null,
  primary key(org_id,incident_id,alert_id), foreign key(org_id,incident_id) references incidents,
  foreign key(org_id,alert_id) references alerts
);
create table incident_comments (
  org_id uuid not null, id uuid default gen_random_uuid(), incident_id uuid not null, actor_id uuid not null,
  at timestamptz not null default now(), body text not null, primary key(org_id,id),
  foreign key(org_id,incident_id) references incidents, foreign key(org_id,actor_id) references organization_members(org_id,user_id)
);
create table incident_timeline (
  org_id uuid not null, id uuid default gen_random_uuid(), incident_id uuid not null, at timestamptz not null,
  detail jsonb not null, primary key(org_id,id), foreign key(org_id,incident_id) references incidents
);
create table event_logs (
  org_id uuid references organizations, id uuid default gen_random_uuid(), device_id uuid,
  observed_at timestamptz not null, received_at timestamptz not null default now(),
  category text not null, severity text not null, detail jsonb not null,
  primary key(org_id,id), foreign key(org_id,device_id) references devices
);
create index event_logs_recent on event_logs(org_id,observed_at desc);
create table configuration_snapshots (
  org_id uuid not null, id uuid default gen_random_uuid(), device_id uuid not null, created_at timestamptz not null,
  body jsonb not null, primary key(org_id,id), foreign key(org_id,device_id) references devices
);
create table maintenance_windows (
  org_id uuid not null, id uuid default gen_random_uuid(), site_id uuid not null, name text not null, period tstzrange not null,
  primary key(org_id,id), foreign key(org_id,site_id) references sites, check(not isempty(period))
);
create table maintenance_devices (
  org_id uuid not null, maintenance_id uuid not null, device_id uuid not null,
  primary key(org_id,maintenance_id,device_id), foreign key(org_id,maintenance_id) references maintenance_windows,
  foreign key(org_id,device_id) references devices
);
create table notification_channels (
  org_id uuid references organizations, id uuid default gen_random_uuid(), label text not null, credential_ref text,
  primary key(org_id,id)
);
create table notification_history (
  org_id uuid not null, id uuid default gen_random_uuid(), channel_id uuid not null, event_key text not null,
  sent_at timestamptz, state text not null, primary key(org_id,id),
  foreign key(org_id,channel_id) references notification_channels, unique(org_id,channel_id,event_key)
);
create table audit_logs (
  org_id uuid references organizations, id uuid default gen_random_uuid(), actor_id uuid, at timestamptz not null default now(),
  action text not null, request_id uuid not null, detail jsonb not null, primary key(org_id,id),
  foreign key(org_id,actor_id) references organization_members(org_id,user_id)
);
create index audit_logs_recent on audit_logs(org_id,at desc);
create table report_definitions (
  org_id uuid references organizations, id uuid default gen_random_uuid(), name text not null, filters jsonb not null,
  primary key(org_id,id)
);
do $$
declare relation record;
begin
  for relation in select tablename from pg_tables where schemaname='public' and tablename = any(array[
    'organizations','users','organization_members','roles','permissions','role_permissions','user_preferences','sites',
    'device_types','devices','device_interfaces','network_links','topologies','topology_nodes','topology_edges','subnets',
    'ip_assignments','vlans','vlan_interfaces','monitoring_collectors','monitoring_profiles','monitoring_jobs','ingestion_batches',
    'metric_definitions','metric_samples','metric_aggregates','availability_events','alert_rules','alerts','alert_events',
    'incidents','incident_alerts','incident_comments','incident_timeline','event_logs','configuration_snapshots','maintenance_windows',
    'maintenance_devices','notification_channels','notification_history','audit_logs','report_definitions'
  ]) loop
    execute format('alter table public.%I enable row level security', relation.tablename);
    execute format('revoke all on public.%I from anon, authenticated', relation.tablename);
  end loop;
end $$;
commit;
