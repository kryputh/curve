import { BoardTabs, CommandSearch } from '../components/BoardUIControls';
import { useState, useEffect } from 'react';
import { ArrowUpRight, Check, Mail, Plus, Search, ShieldCheck, Users, MoreHorizontal, LockKeyhole } from 'lucide-react';
import type { Invite, InviteRole } from '../components/ui/illos-team-invite-card';
import AnimatedDropdown, { dropdownOptions } from '../components/ui/animated-dropdown';
import { AppDialog } from '../components/AppDialog';
import { TeamBannerArt } from '../components/ui/team-banner-art';
import { WorkspaceNotifications } from '../components/WorkspaceNotifications';
import '../components/workspace-banners.css';
import '../components/analytics-banner-size.css';
import { DataTable } from '../components/application/data-table/data-table';
import { Avatar } from '../components/base/avatar/avatar';
import { Chip, type ChipColor } from '../components/base/badges/chip';
import { StatusDot } from '../components/base/badges/status-dot';
import { Checkbox } from '../components/base/checkbox/checkbox';
import { Modal, ModalHeader, ModalBody, ModalFooter } from '../components/base/modal/modal';
import { Button } from '../components/base/buttons/button';
import { TextField,InputBase } from '../components/base/input/input';
import { Label } from '../components/base/input/label';
import { RiUserAddLine } from '@remixicon/react';
import { Select, SelectItem } from '../components/base/select/select';
import type { ColumnDef } from '@tanstack/react-table';
import { newId, useBrowserState } from '../lib/ui-state';
import './team-access.css';

export type Member = { id: string; name: string; email: string; role: string; status: 'Active' | 'Pending' | 'Deactivated'; teams?: string[]; lastActive?: string; twoFactorEnabled?: boolean };
const roles: InviteRole[] = [
  { value: 'Editor', label: 'Editor', description: 'Edit projects and reports' },
  { value: 'Admin', label: 'Admin', description: 'Manage members and access' },
  { value: 'Viewer', label: 'Viewer', description: 'Read analytics and reports' },
];
const initialMembers: Member[] = [{ id: 'owner', name: 'Kryputh', email: '', role: 'Owner', status: 'Active' }];
const memberName = (member: Member) => member.id === 'owner' && member.name === 'Workspace owner' ? 'Kryputh' : member.name || member.email.split('@')[0];
const initials = (name: string) => name.trim().split(/\s+/).map(part => part[0]).slice(0, 2).join('').toUpperCase();

const groupColor = (value:string):ChipColor => ({product:'cyan',engineering:'blue',design:'purple',operations:'orange',marketing:'yellow',sales:'lime',support:'rose'} as Record<string,ChipColor>)[value.toLowerCase()] ?? 'neutral';

export function TeamAccessPage({ workspaceName = 'Stellar ecosystem' }: { workspaceName?: string }) {
  const [members, setMembers] = useBrowserState<Member[]>('curve.ui.members.v1', initialMembers);
  const [inviteOpen,setInviteOpen]=useState(false);
  const [inviteEmail,setInviteEmail]=useState('');
  const [inviteRole,setInviteRole]=useState('Editor');
  const [inviteError,setInviteError]=useState('');
  const [query, setQuery] = useState('');
  const [rosterTab, setRosterTab] = useState<'Active' | 'Pending' | 'Deactivated'>('Active');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [roleFilter, setRoleFilter] = useState('All roles');
  const [notice, setNotice] = useState('');
  useEffect(()=>{if(notice)window.dispatchEvent(new CustomEvent('curve:notice',{detail:{kind:/unavailable|not connected/i.test(notice)?'warning':'success',title:notice}}));},[notice]);
  const [removing, setRemoving] = useState<Member | null>(null);
  const currentMembers = members.filter(member => member.status === 'Active');
  const pendingInvites: Invite[] = members.filter(member => member.status === 'Pending').map(({ email, role }) => ({ email, role }));
  const tabMembers = members.filter(member => member.status === rosterTab);
  const visibleMembers = tabMembers.filter(member =>
    (roleFilter === 'All roles' || member.role === roleFilter || (roleFilter === 'Administrators' && (member.role === 'Owner' || member.role === 'Admin'))) &&
    `${memberName(member)} ${member.email}`.toLowerCase().includes(query.trim().toLowerCase()),
  );
  const selectableIds = visibleMembers.filter(member => member.id !== 'owner' && member.role !== 'Owner' && member.email).map(member => member.id);
  const allSelected = selectableIds.length > 0 && selectableIds.every(id => selectedIds.includes(id));
  const copyEmails = async (emails: string[]) => {
    try { await navigator.clipboard.writeText(emails.join(', ')); setNotice('Email addresses copied.'); }
    catch { setNotice('Clipboard access is unavailable. You can select and copy email addresses from the table.'); }
  };
  const selectTab = (status: typeof rosterTab) => { setRosterTab(status); setSelectedIds([]); };
  const viewPeople = (status: typeof rosterTab) => {
    selectTab(status);
    setRoleFilter('All roles');
    setQuery('');
  };

  const invite = (emails: string[], role: string) => {
    const duplicates = emails.filter(email => members.some(member => member.email.toLowerCase() === email));
    if (duplicates.length) throw new Error(`${duplicates.join(', ')} ${duplicates.length === 1 ? 'is' : 'are'} already in this workspace or its pending invitations.`);
    setMembers(current => [...current, ...emails.map(email => ({ id: newId(), name: email.split('@')[0], email, role, status: 'Pending' as const }))]);
    setNotice(`${emails.length === 1 ? 'Invitation draft saved.' : `${emails.length} invitation drafts saved.`} Email delivery is not connected yet.`);
  };

  const copyInvitationEmail = async ({ email }: Invite) => {
    await navigator.clipboard.writeText(email);
    setNotice('Email address copied.');
  };

  const columns:ColumnDef<Member>[] = [
    {id:'selection',enableSorting:false,header:()=><Checkbox slot={null} size="sm" aria-label="Select all visible members" isSelected={allSelected} isIndeterminate={selectedIds.length>0&&!allSelected} isDisabled={!selectableIds.length} onChange={checked=>setSelectedIds(checked?selectableIds:[])}/>,meta:{className:'team-bui-selection'},cell:({row})=>{const member=row.original;return (<Checkbox slot={null} size="sm" aria-label={`Select ${memberName(member)}`} isSelected={selectedIds.includes(member.id)} isDisabled={member.id==='owner'||member.role==='Owner'||!member.email} onChange={checked=>setSelectedIds(current=>checked?[...current,member.id]:current.filter(id=>id!==member.id))}/>);}},
    {id:'member',accessorFn:memberName,enableSorting:true,header:'Member',meta:{className:'team-bui-member'},cell:({row})=>{const member=row.original;return (<div className="team-member-identity"><Avatar size="sm" src={member.id==='owner'?'/avatars/kryputh.png':undefined} initials={initials(memberName(member))} alt="" color="neutral"/><div><div className="team-member-name">{memberName(member)}{member.id==='owner'&&<Chip variant="caption" color="gray" className="team-boardui-you">You</Chip>}</div><span className="team-member-email">{member.email&&member.email!=='Local developer'?member.email:'Account owner'}</span></div></div>);}},
    {id:'role',enableSorting:false,header:'Status',meta:{className:'team-bui-role'},cell:({row})=><span className="team-boardui-static-status"><StatusDot color={row.original.status==='Active'?'green':row.original.status==='Pending'?'yellow':'indigo'} halo/>{row.original.status==='Pending'?'Invited':row.original.status}</span>},
    {id:'teams',enableSorting:false,header:'Teams',meta:{className:'team-bui-teams'},cell:({row})=>{const member=row.original;return (<div className="team-boardui-tags">{member.teams?.length?member.teams.map(team=><Chip key={team} variant="caption" color={groupColor(team)}>{team}</Chip>):<span className="team-unavailable">Unassigned</span>}</div>);}},
    {id:'lastActive',enableSorting:false,header:'Last active',meta:{className:'team-bui-active'},cell:({row})=>{const member=row.original;return (member.status==='Pending'?<span className="team-invite-draft">Not sent</span>:member.status==='Deactivated'?<span className="team-unavailable">Deactivated</span>:member.lastActive&&Number.isFinite(Date.parse(member.lastActive))?<time dateTime={member.lastActive}>{new Date(member.lastActive).toLocaleDateString('en-US',{month:'short',day:'numeric'})}</time>:<span className="team-unavailable" title="Activity tracking is not connected">Not recorded</span>);}},
    {id:'twoFactor',enableSorting:false,header:'Two-factor',meta:{className:'team-bui-security'},cell:({row})=>{const member=row.original;return (typeof member.twoFactorEnabled==='boolean'?<span className="team-boardui-security"><StatusDot color={member.twoFactorEnabled?'green':'yellow'} halo={false}/>{member.twoFactorEnabled?'On':'Off'}</span>:<span className="team-unavailable" title="Account security is not connected">Unavailable</span>);}},
    {id:'actions',enableSorting:false,header:()=><span className="sr-only">Member actions</span>,meta:{className:'team-bui-actions'},cell:({row})=>{const member=row.original;return (member.id==='owner'||member.role==='Owner'?<span className="team-owner-lock" title="Workspace owner is protected"><ShieldCheck size={14}/></span>:<AnimatedDropdown label={`Actions for ${memberName(member)}`} value="" icon={<MoreHorizontal size={16}/>} className="team-member-menu" options={[
              {value:'copy',label:'Copy email address'},
              ...['Admin','Editor','Viewer'].map(role=>({value:'role:'+role,label:'Set role: '+role})),
              ...(member.status==='Pending'?[]:[{value:'access',label:member.status==='Deactivated'?'Reactivate member':'Deactivate member'}]),
              {value:'remove',label:member.status==='Pending'?'Cancel invitation draft':'Remove member'},
            ]} onValueChange={action=>{if(action==='copy')void copyEmails([member.email]);else if(action.startsWith('role:')){setMembers(current=>current.map(row=>row.id===member.id?{...row,role:action.slice(5)}:row));setNotice('Member role updated.');}else if(action==='access'){setMembers(current=>current.map(row=>row.id===member.id?{...row,status:member.status==='Deactivated'?'Active':'Deactivated'}:row));setSelectedIds([]);setNotice(member.status==='Deactivated'?'Member reactivated in this browser.':'Member deactivated in this browser.');}else setRemoving(member);}}/>);}},
  ];

  return (
    <div className="page-container app-admin curve-team-page boardui-team-scope">
      <section className="hero-banner workspace-banner team-banner" aria-labelledby="team-page-title">
        <WorkspaceNotifications/>
        <TeamBannerArt/>
        <div className="hero-content">
          <div className="hero-tag"><span>{workspaceName}</span></div>
          <h1 id="team-page-title" className="hero-title">Team &amp; access</h1>
          <p className="hero-subtitle">Manage the people and permissions in your workspace</p>
          <Button size="small" className="team-invite-boardui-green" leadingIcon={RiUserAddLine} onClick={()=>{setInviteError('');setInviteOpen(true);}}>Invite members</Button>
        </div>

      </section>

      {notice && <div className="team-notice" role="status"><Check size={14}/><span>{notice}</span><button type="button" onClick={() => setNotice('')} aria-label="Dismiss team notification">Dismiss</button></div>}


      <section className="roster-stats" aria-label="Team overview">
        {([
          ['Members', currentMembers.length, 'Active accounts', Users, 'Active', '#15803d'],
          ['Invitations', pendingInvites.length, 'Unsent drafts', Mail, 'Pending', '#2563eb'],
          ['Admins', currentMembers.filter(m=>m.role==='Admin'||m.role==='Owner').length, 'Including owners', ShieldCheck, 'Active', '#000'],
          ['Deactivated', members.filter(m=>m.status==='Deactivated').length, 'Access removed', LockKeyhole, 'Deactivated', '#b45309'],
        ] as const).map(([label,total,hint,Icon,status,color])=>{
          const selected=rosterTab===status && roleFilter===(label==='Admins'?'Administrators':'All roles');
          return <button type="button" key={label} aria-pressed={selected} aria-controls="team-people-panel" onClick={()=>{viewPeople(status);if(label==='Admins')setRoleFilter('Administrators')}}>
            <span style={{background:color}}><Icon size={16}/></span>{label}<ArrowUpRight size={15}/>
            <strong>{total}</strong><small>{hint}</small>
          </button>
        })}
      </section>
      <section id="current-team-members" className="team-roster team-people-roster" aria-label="Workspace people">
        <header className="team-people-toolbar">
          <BoardTabs label="Member views">{[
            {label:'Members',status:'Active' as const}, {label:'Invited',status:'Pending' as const}, {label:'Deactivated',status:'Deactivated' as const},
          ].map(item=><button type="button" role="tab" id={`team-tab-${item.status}`} aria-controls="team-people-panel" aria-selected={rosterTab===item.status} key={item.status} onClick={()=>selectTab(item.status)}>{item.label}<span>{members.filter(member=>member.status===item.status).length}</span></button>)}</BoardTabs>
          <div className="team-roster-controls">
            <AnimatedDropdown label="Filter members by role" value={roleFilter} onValueChange={value=>{setRoleFilter(value);setSelectedIds([]);}} options={dropdownOptions(['All roles','Administrators','Owner','Admin','Editor','Viewer'])}/>
            <CommandSearch><Search size={14}/><input type="search" aria-label="Search team members" placeholder="Search members..." value={query} onChange={event=>{setQuery(event.target.value);setSelectedIds([]);}}/></CommandSearch>
          </div>
        </header>
        {selectedIds.length>0&&<div className="team-selection-toolbar"><span>{selectedIds.length} selected</span><button type="button" onClick={()=>copyEmails(members.filter(member=>selectedIds.includes(member.id)).map(member=>member.email))}>Copy emails</button><button type="button" onClick={()=>setSelectedIds([])}>Clear selection</button></div>}
        <div id="team-people-panel" role="tabpanel" aria-labelledby={`team-tab-${rosterTab}`}>
        <DataTable data={visibleMembers} columns={columns} getRowId={member=>member.id} label="Team members" className="team-people-table bui-team-table" selectedIds={selectedIds} rowAttributes={member=>({className:'team-boardui-row','data-member-role':member.role})} emptyState={<span/>}/>
        {!visibleMembers.length&&<div className="team-members-empty"><Users size={23}/><h3>{query||roleFilter!=='All roles'?'No matching members':rosterTab==='Pending'?'No invitation drafts':rosterTab==='Deactivated'?'No deactivated members':'No current members'}</h3><p>{query||roleFilter!=='All roles'?'Try another name, email address or role.':rosterTab==='Pending'?'Invite teammates below to create an invitation draft.':rosterTab==='Deactivated'?'Members whose access you deactivate will appear here.':'Accepted team members will appear here.'}</p>{(query||roleFilter!=='All roles')&&<button type="button" onClick={()=>{setQuery('');setRoleFilter('All roles');}}>Clear filters</button>}</div>}
        </div>
        <footer className="team-roster-footer"><span>Showing {visibleMembers.length} of {tabMembers.length} {rosterTab==='Pending'?'invitation drafts':'members'}</span><span>Saved in this browser &middot; Activity and security not connected</span></footer>
      </section>
      <Modal isOpen={inviteOpen} onOpenChange={setInviteOpen} className="boardui-team-scope" aria-label="Invite members">
        <ModalHeader title="Invite members" description="Choose who can access your Curve workspace." icon={RiUserAddLine}/>
        <ModalBody><form id="curve-invite-form" className="grid gap-4" onSubmit={event=>{event.preventDefault();const emails=[...new Set(inviteEmail.split(/[,;\n]+/).map(email=>email.trim().toLowerCase()).filter(Boolean))];if(!emails.length||emails.some(email=>!/^\S+@\S+\.\S+$/.test(email))){setInviteError('Enter valid email addresses, separated by commas.');window.dispatchEvent(new CustomEvent('curve:notice',{detail:{kind:'error',title:'Check the email addresses',description:'Use valid addresses separated by commas.'}}));return;}try{invite(emails,inviteRole);setInviteEmail('');setInviteOpen(false);}catch(error){setInviteError(error instanceof Error?error.message:'Could not create invitations.');}}}>
        <TextField aria-label="Email addresses" value={inviteEmail} onChange={setInviteEmail}><Label>Email addresses</Label><InputBase autoFocus placeholder="name@example.com, teammate@example.com"/></TextField>
        <Select aria-label="Invitation role" selectedKey={inviteRole} onSelectionChange={key=>setInviteRole(String(key))} popoverClassName="boardui-team-scope">{roles.map(role=><SelectItem key={role.value} id={role.value} textValue={role.label}>{role.label}</SelectItem>)}</Select>
        <p className="text-body-2-regular text-text-secondary">Invitations are saved as drafts until email delivery is connected.</p>{inviteError&&<p role="alert" className="text-body-medium text-red-600">{inviteError}</p>}
        </form></ModalBody><ModalFooter><Button variant="secondary" size="small" onClick={()=>setInviteOpen(false)}>Cancel</Button><Button size="small" leadingIcon={RiUserAddLine} className="team-invite-boardui-green" type="submit" form="curve-invite-form">Create invitations</Button></ModalFooter>
      </Modal>

      <AppDialog open={!!removing} title={removing?.status==='Pending'?'Cancel invitation draft?':'Remove team member?'} description="This updates the member list saved in this browser." onClose={() => setRemoving(null)}>
        <p className="app-dialog-copy">Remove {removing ? memberName(removing) : ''} from this workspace?</p>
        <footer className="app-form-footer"><button type="button" className="app-button" onClick={() => setRemoving(null)}>Cancel</button><button type="button" className="app-button danger" onClick={() => { setMembers(current => current.filter(member => member.id !== removing?.id)); setRemoving(null); setNotice('Member removed from this workspace.'); }}>{removing?.status==='Pending'?'Cancel invitation':'Remove member'}</button></footer>
      </AppDialog>
    </div>
  );
}
