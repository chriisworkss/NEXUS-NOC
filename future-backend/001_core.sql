-- FUTURE DESIGN DRAFT. Do not apply to the frontend demo.
begin;
create table organizations (id uuid primary key default gen_random_uuid(), name text not null);
create table users (id uuid primary key references auth.users(id), display_name text not null);
create table roles (key text primary key);
create table permissions (key text primary key);
create table role_permissions (
  role_key text references roles, permission_key text references permissions,
  primary key (role_key, permission_key)
);
create table organization_members (
  org_id uuid references organizations, user_id uuid references users, role_key text not null references roles,
  primary key (org_id,user_id)
);
create table sites (
  org_id uuid references organizations, id uuid default gen_random_uuid(), code text not null, name text not null,
  primary key (org_id,id), unique(org_id,code)
);
create table device_types (key text primary key, label text not null);
create table devices (
  org_id uuid not null, id uuid default gen_random_uuid(), site_id uuid not null, kind text not null references device_types,
  hostname text not null, management_ip inet not null, attributes jsonb not null default '{}',
  primary key (org_id,id), foreign key (org_id,site_id) references sites,
  unique(org_id,hostname), unique(org_id,management_ip)
);
create table device_interfaces (
  org_id uuid not null, id uuid default gen_random_uuid(), device_id uuid not null, name text not null,
  settings jsonb not null default '{}', primary key(org_id,id),
  foreign key(org_id,device_id) references devices, unique(org_id,device_id,name)
);
create table network_links (
  org_id uuid not null, id uuid default gen_random_uuid(), a uuid not null, b uuid not null, label text not null,
  primary key(org_id,id), foreign key(org_id,a) references device_interfaces, foreign key(org_id,b) references device_interfaces,
  check(a<>b), unique(org_id,a,b)
);
create table topologies (
  org_id uuid references organizations, id uuid default gen_random_uuid(), name text not null,
  revision bigint not null default 1, primary key(org_id,id)
);
create table topology_nodes (
  org_id uuid not null, topology_id uuid not null, device_id uuid not null, x real not null, y real not null,
  primary key(org_id,topology_id,device_id), foreign key(org_id,topology_id) references topologies,
  foreign key(org_id,device_id) references devices
);
create table topology_edges (
  org_id uuid not null, topology_id uuid not null, link_id uuid not null,
  primary key(org_id,topology_id,link_id), foreign key(org_id,topology_id) references topologies,
  foreign key(org_id,link_id) references network_links
);
create table subnets (
  org_id uuid not null, id uuid default gen_random_uuid(), site_id uuid not null, prefix cidr not null, gateway inet,
  primary key(org_id,id), foreign key(org_id,site_id) references sites, unique(org_id,prefix),
  check(gateway is null or gateway <<= prefix)
);
create table ip_assignments (
  org_id uuid not null, id uuid default gen_random_uuid(), subnet_id uuid not null, device_id uuid, address inet not null,
  kind text not null check(kind in ('reserved','static','dhcp')), primary key(org_id,id),
  foreign key(org_id,subnet_id) references subnets, foreign key(org_id,device_id) references devices, unique(org_id,address)
);
create table vlans (
  org_id uuid not null, id uuid default gen_random_uuid(), site_id uuid not null, subnet_id uuid,
  number smallint not null check(number between 1 and 4094), name text not null,
  primary key(org_id,id), foreign key(org_id,site_id) references sites, foreign key(org_id,subnet_id) references subnets,
  unique(org_id,site_id,number)
);
create table vlan_interfaces (
  org_id uuid not null, vlan_id uuid not null, interface_id uuid not null, mode text not null check(mode in ('access','native','tagged')),
  primary key(org_id,vlan_id,interface_id), foreign key(org_id,vlan_id) references vlans,
  foreign key(org_id,interface_id) references device_interfaces
);
create table user_preferences (user_id uuid primary key references users, values jsonb not null default '{}');
commit;
