import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { signal, type WritableSignal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { Subject } from 'rxjs';
import { By } from '@angular/platform-browser';
import { AuthService } from '../../../core/services/auth.service';
import { ROLES, type AuthState } from '../../../core/models/auth.models';
import { Pagination } from '../../../shared/components/pagination/pagination';
import { AdminAudit } from './admin-audit';
import { AdminAuditService } from './admin-audit.service';
import { DEFAULT_AUDIT_QUERY, type AdminAuditEvent, type AdminAuditPage } from './admin-audit.models';

describe('Audit logs component', () => {
  const actor = '00000000-0000-4000-8000-000000000002';
  const event: AdminAuditEvent = { auditId: '00000000-0000-4000-8000-000000000001', actorUserId: actor, action: 'ReportResolved', targetType: 'Report', targetId: null, createdAt: '2026-11-24T08:00:00Z' };
  let session: WritableSignal<AuthState>;
  let fixture: ComponentFixture<AdminAudit>;
  let requests: Subject<AdminAuditPage>[];
  const getAuditEvents = vi.fn();
  beforeEach(() => {
    session = signal<AuthState>({status:'authenticated',user:{userId:actor,fullName:'Test Administrator',email:'admin@example.invalid',role:ROLES.administrator,isEmailVerified:true},accessTokenExpiresAt:Date.now()+60000,refreshTokenExpiresAt:Date.now()+120000});
    requests = [];
    getAuditEvents.mockReset();
    getAuditEvents.mockImplementation(() => { const request = new Subject<AdminAuditPage>(); requests.push(request); return request; });
    TestBed.configureTestingModule({providers:[{provide:AuthService,useValue:{state:session.asReadonly(),currentState:()=>session()}},{provide:AdminAuditService,useValue:{getAuditEvents}}]});
  });
  function root(): HTMLElement { return fixture.nativeElement as HTMLElement; }
  async function start() { fixture = TestBed.createComponent(AdminAudit); fixture.detectChanges(); await fixture.whenStable(); fixture.detectChanges(); }
  function respond(items = [event], totalCount = items.length) { const r = requests[requests.length-1]; r.next({items,totalCount,page:1,pageSize:20}); r.complete(); fixture.detectChanges(); }
  function enter(name: string, value: string) { const input = root().querySelector<HTMLInputElement | HTMLSelectElement>(`[name="${name}"]`)!; input.value = value; input.dispatchEvent(new Event(input.tagName === 'SELECT' ? 'change' : 'input',{bubbles:true})); }
  function apply() { root().querySelector('form')!.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true})); fixture.detectChanges(); }
  it('loads default query',async()=>{await start(); expect(getAuditEvents).toHaveBeenCalledOnce(); expect(getAuditEvents).toHaveBeenCalledWith(DEFAULT_AUDIT_QUERY);});
  it('shows loading without fabricated rows',async()=>{await start(); expect(root().querySelector('sm-loading-indicator')).not.toBeNull(); expect(root().querySelector('tbody')).toBeNull();});
  it('renders contracted fields only',async()=>{await start(); respond([{...event,correlationId:'PRIVATE'} as AdminAuditEvent]); const text=root().querySelector('tbody')?.textContent; expect(text).toContain(event.action); expect(text).toContain(actor); expect(text).toContain(event.auditId); expect(text).toContain('Not recorded'); expect(text).not.toContain('PRIVATE');});
  it('renders genuine empty state',async()=>{await start(); respond([]); expect(root().textContent).toContain('No audit events found');});
  it('blocks anonymous access',async()=>{session.set({status:'anonymous'}); await start(); expect(getAuditEvents).not.toHaveBeenCalled(); expect(root().textContent).toContain('Audit records unavailable');});
  it('clears records after logout',async()=>{await start(); respond(); session.set({status:'anonymous'}); fixture.detectChanges(); expect(root().textContent).not.toContain(event.auditId); expect(root().querySelector('form')).toBeNull();});
  it('cancels pending request on logout',async()=>{await start(); session.set({status:'anonymous'}); fixture.detectChanges(); expect(requests[0].observed).toBe(false);});
  it('cancels pending request on destruction',async()=>{await start(); fixture.destroy(); expect(requests[0].observed).toBe(false);});
  it('applies all supported filters',async()=>{await start(); const target='00000000-0000-4000-8000-000000000003'; const filters={actorUserId:actor,targetId:target,action:'ReportResolved',targetType:'Report',fromUtc:'2026-11-24T00:00:00Z',toUtc:'2026-11-25T00:00:00Z',sortBy:'Action',sortDirection:'asc'}; for(const [name,value] of Object.entries(filters)) enter(name,value); apply(); expect(getAuditEvents).toHaveBeenLastCalledWith({...DEFAULT_AUDIT_QUERY,...filters});});
  it.each([{actorUserId:'invalid'},{targetId:'invalid'},{fromUtc:'2026-11-24T08:00:00+05:30'},{fromUtc:'2026-11-25T00:00:00Z',toUtc:'2026-11-24T00:00:00Z'}])('blocks invalid filters %j',async filters=>{await start(); for(const [name,value] of Object.entries(filters)) enter(name,value!); apply(); expect(getAuditEvents).toHaveBeenCalledOnce(); expect(root().querySelector('[role="alert"]')).not.toBeNull(); expect(root().querySelector('tbody')).toBeNull(); expect(requests[0].observed).toBe(false);});
  it('resets invalid filters',async()=>{await start(); enter('actorUserId','bad'); apply(); Array.from(root().querySelectorAll('button')).find(b=>b.textContent?.trim()==='Reset')!.click(); fixture.detectChanges(); expect(getAuditEvents).toHaveBeenLastCalledWith(DEFAULT_AUDIT_QUERY); expect(root().querySelector('[role="alert"]')).toBeNull();});
  it('requests the selected page',async()=>{await start(); respond([event],41); fixture.debugElement.query(By.directive(Pagination)).componentInstance.pageChange.emit(2); expect(getAuditEvents).toHaveBeenLastCalledWith({...DEFAULT_AUDIT_QUERY,page:2});});
  it('resets page with new page size',async()=>{await start(); respond([event],41); fixture.debugElement.query(By.directive(Pagination)).componentInstance.pageSizeChange.emit(50); expect(getAuditEvents).toHaveBeenLastCalledWith({...DEFAULT_AUDIT_QUERY,pageSize:50});});
  it('sanitizes private server error',async()=>{await start(); requests[0].error(new HttpErrorResponse({status:503,error:{title:'private database details'}})); fixture.detectChanges(); expect(root().textContent).toContain('The service is temporarily unavailable.'); expect(root().textContent).not.toContain('private database details');});
  it.each([401,403])('disables retry on HTTP %s',async status=>{await start(); requests[0].error(new HttpErrorResponse({status})); fixture.detectChanges(); expect(root().querySelector('sm-error-state button')).toBeNull();});
  it('exposes no record mutation controls',async()=>{await start(); respond(); expect(root().querySelector('tbody button, tbody a, tbody input')).toBeNull();});
});