import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { signal, type WritableSignal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject, Subject } from 'rxjs';
import { AuthService } from '../../../core/services/auth.service';
import { ROLES, type AuthState } from '../../../core/models/auth.models';
import { AdminProviderDetails } from './admin-provider-details';
import { AdminProvidersService } from './admin-providers.service';
import type { AdminProvider } from './admin-providers.models';
describe('Provider detail and review UI',()=>{
 const id='00000000-0000-4000-8000-000000000001';
 const other='00000000-0000-4000-8000-000000000003';
 const provider:AdminProvider={providerId:id,businessName:'Test Business',status:'PendingReview',updatedAt:'2026-11-24T08:00:00Z',version:'AAAAAAAAAAE='};
 let session:WritableSignal<AuthState>;
 let params:BehaviorSubject<ReturnType<typeof convertToParamMap>>;
 let fixture:ComponentFixture<AdminProviderDetails>;
 let reads:Subject<AdminProvider>[];let writes:Subject<AdminProvider>[];
 const getProviderById=vi.fn();const reviewProvider=vi.fn();
 beforeEach(()=>{
  session=signal<AuthState>({status:'authenticated',user:{userId:'00000000-0000-4000-8000-000000000002',fullName:'Test Administrator',email:'admin@example.invalid',role:ROLES.administrator,isEmailVerified:true},accessTokenExpiresAt:Date.now()+60000,refreshTokenExpiresAt:Date.now()+120000});
  params=new BehaviorSubject(convertToParamMap({id}));reads=[];writes=[];
  getProviderById.mockReset();reviewProvider.mockReset();
  getProviderById.mockImplementation(()=>{const s=new Subject<AdminProvider>();reads.push(s);return s;});
  reviewProvider.mockImplementation(()=>{const s=new Subject<AdminProvider>();writes.push(s);return s;});
  TestBed.configureTestingModule({providers:[provideRouter([]),{provide:ActivatedRoute,useValue:{snapshot:{paramMap:params.value},paramMap:params}},{provide:AuthService,useValue:{state:session.asReadonly(),currentState:()=>session()}},{provide:AdminProvidersService,useValue:{getProviderById,reviewProvider}}]});
 });
 function root():HTMLElement{return fixture.nativeElement as HTMLElement;}
 function button(label:string):HTMLButtonElement{const b=Array.from(root().querySelectorAll('button')).find(x=>x.textContent?.trim()===label);expect(b).toBeDefined();return b!;}
 async function start(){fixture=TestBed.createComponent(AdminProviderDetails);fixture.detectChanges();await fixture.whenStable();const d=root().querySelector('dialog')!;Object.defineProperties(d,{showModal:{value:vi.fn(()=>{d.open=true;})},close:{value:vi.fn(()=>{d.open=false;})}});fixture.detectChanges();}
 async function respond(p=provider){const s=reads[reads.length-1];s.next(p);s.complete();fixture.detectChanges();await fixture.whenStable();fixture.detectChanges();}
 async function open(label='Reject provider'){const t=root().querySelector('textarea')!;t.value='Reviewed documents';t.dispatchEvent(new Event('input',{bubbles:true}));fixture.detectChanges();await fixture.whenStable();fixture.detectChanges();button(label).click();fixture.detectChanges();expect(root().querySelector('dialog')?.open).toBe(true);}
 async function submit(label='Reject provider'){await open(label);button('Confirm review').click();fixture.detectChanges();}
 it('loads the route identifier and shows loading',async()=>{await start();expect(getProviderById).toHaveBeenCalledWith(id);expect(root().querySelector('sm-loading-indicator')).not.toBeNull();});
 it('renders returned provider details',async()=>{await start();await respond();expect(root().textContent).toContain('Test Business');expect(root().textContent).toContain(id);});
 it('blocks anonymous reads',async()=>{session.set({status:'anonymous'});await start();expect(getProviderById).not.toHaveBeenCalled();});
 it('blocks invalid route identifiers',async()=>{params.next(convertToParamMap({id:'invalid'}));await start();expect(getProviderById).not.toHaveBeenCalled();});
 it.each(['Draft','Approved','ChangesRequested','Rejected','Suspended'] as const)('hides review for %s',async status=>{await start();await respond({...provider,status});expect(root().querySelector('textarea[name=reason]')).toBeNull();});
 it('requires a reason before any decision, including approval',async()=>{await start();await respond();expect(button('Reject provider').disabled).toBe(true);expect(button('Approve provider').disabled).toBe(true);});
 it('does not write before confirmation',async()=>{await start();await respond();await open();expect(reviewProvider).not.toHaveBeenCalled();});
 it('cancels confirmation without writing',async()=>{await start();await respond();await open();button('Cancel').click();fixture.detectChanges();expect(reviewProvider).not.toHaveBeenCalled();});
 it.each([['Reject provider','Rejected'],['Request changes','ChangesRequested'],['Approve provider','Approved']] as const)('submits %s only once',async(label,decision)=>{await start();await respond();await submit(label);button('Confirm review').click();expect(reviewProvider).toHaveBeenCalledOnce();expect(reviewProvider).toHaveBeenCalledWith(provider,decision,'Reviewed documents');writes[0].next({...provider,status:decision,version:'AAAAAAAAAAI='});writes[0].complete();fixture.detectChanges();expect(root().textContent).toContain('Provider review recorded successfully.');expect(root().querySelector('textarea[name=reason]')).toBeNull();});
 it.each([409,503])('requires fresh GET after %s',async status=>{await start();await respond();await submit();writes[0].error(new HttpErrorResponse({status}));fixture.detectChanges();expect(root().querySelector('textarea[name=reason]')).toBeNull();button('Reload provider details').click();fixture.detectChanges();expect(getProviderById).toHaveBeenCalledTimes(2);expect(reviewProvider).toHaveBeenCalledOnce();});
 it('clears details and cancels pending write on logout',async()=>{await start();await respond();await submit();session.set({status:'anonymous'});fixture.detectChanges();expect(writes[0].observed).toBe(false);expect(root().textContent).not.toContain('Test Business');});
 it('discards confirmation on route change',async()=>{await start();await respond();await open();params.next(convertToParamMap({id:other}));fixture.detectChanges();expect(root().querySelector('dialog')?.open).toBe(false);expect(getProviderById).toHaveBeenLastCalledWith(other);expect(reviewProvider).not.toHaveBeenCalled();});
 it('cancels unfinished reads on destruction',async()=>{await start();fixture.destroy();expect(reads[0].observed).toBe(false);});
});