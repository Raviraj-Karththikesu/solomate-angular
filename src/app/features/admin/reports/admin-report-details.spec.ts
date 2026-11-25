import {
  TestBed, type ComponentFixture,
} from '@angular/core/testing';
import { signal, type WritableSignal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import {
  ActivatedRoute, convertToParamMap, provideRouter,
} from '@angular/router';
import { BehaviorSubject, Subject } from 'rxjs';

import { AuthService } from '../../../core/services/auth.service';
import {
  ROLES, type AuthState,
} from '../../../core/models/auth.models';

import { AdminReportDetails } from './admin-report-details';
import { AdminReportsService } from './admin-reports.service';
import type {
  AdminReport, ReportStartResult, ReportDecisionResult,
} from './admin-reports.models';

describe('Report details and decisions UI', () => {
  const id = '00000000-0000-4000-8000-000000000001';
  const other = '00000000-0000-4000-8000-000000000003';

  const report: AdminReport = {
    reportId: id,
    origin: 'TestOrigin',
    category: 'TestCategory',
    caseStatus: 'Open',
    createdAt: '2026-11-24T08:00:00Z',
    messageId: null,
    permittedEvidenceSummary: 'Permitted report summary',
    evidence: [{
      evidenceId: other,
      reportId: id,
      evidenceType: 'TestEvidence',
      permittedSummary: 'Authorized evidence text',
    }],
    version: 'AAAAAAAAAAE=',
  };

  const reviewing: AdminReport = {
    ...report,
    caseStatus: 'Reviewing',
    version: 'AAAAAAAAAAI=',
  };

  let session: WritableSignal<AuthState>;
  let params: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  let fixture: ComponentFixture<AdminReportDetails>;
  let reads: Subject<AdminReport>[];
  let starts: Subject<ReportStartResult>[];
  let decisions: Subject<ReportDecisionResult>[];

  const getReportById = vi.fn();
  const startReview = vi.fn();
  const decideReport = vi.fn();

  beforeEach(() => {
    session = signal<AuthState>({
      status: 'authenticated',
      user: {
        userId: '00000000-0000-4000-8000-000000000002',
        fullName: 'Test Administrator',
        email: 'admin@example.invalid',
        role: ROLES.administrator,
        isEmailVerified: true,
      },
      accessTokenExpiresAt: Date.now() + 60000,
      refreshTokenExpiresAt: Date.now() + 120000,
    });

    params = new BehaviorSubject(convertToParamMap({ id }));
    reads = [];
    starts = [];
    decisions = [];

    getReportById.mockReset();
    startReview.mockReset();
    decideReport.mockReset();

    getReportById.mockImplementation(() => {
      const s = new Subject<AdminReport>();
      reads.push(s);
      return s;
    });

    startReview.mockImplementation(() => {
      const s = new Subject<ReportStartResult>();
      starts.push(s);
      return s;
    });

    decideReport.mockImplementation(() => {
      const s = new Subject<ReportDecisionResult>();
      decisions.push(s);
      return s;
    });

    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { paramMap: params.value },
            paramMap: params,
          },
        },
        {
          provide: AuthService,
          useValue: {
            state: session.asReadonly(),
            currentState: () => session(),
          },
        },
        {
          provide: AdminReportsService,
          useValue: {
            getReportById,
            startReview,
            decideReport,
          },
        },
      ],
    });
  });

  function root(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  function findButton(label: string) {
    return Array.from(root().querySelectorAll('button'))
      .find(b => b.textContent?.trim() === label);
  }

  function button(label: string): HTMLButtonElement {
    const b = findButton(label);
    expect(b).toBeDefined();
    return b!;
  }

  async function start(): Promise<void> {
    fixture = TestBed.createComponent(AdminReportDetails);
    fixture.detectChanges();
    await fixture.whenStable();

    const dialog = root().querySelector('dialog')!;

    Object.defineProperties(dialog, {
      showModal: {
        value: vi.fn(() => { dialog.open = true; }),
      },
      close: {
        value: vi.fn(() => { dialog.open = false; }),
      },
    });

    fixture.detectChanges();
  }

  async function respond(value = report): Promise<void> {
    const request = reads[reads.length - 1];

    request.next(value);
    request.complete();

    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  async function enterReason(value = 'Reviewed evidence') {
    const area = root().querySelector('textarea')!;
    area.value = value;

    area.dispatchEvent(
      new Event('input', { bubbles: true }),
    );

    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  function open(label = 'Start review') {
    button(label).click();
    fixture.detectChanges();
    expect(root().querySelector('dialog')?.open).toBe(true);
  }

  function submit() {
    button('Confirm action').click();
    fixture.detectChanges();
  }

  it('loads a valid route identifier', async () => {
    await start();
    expect(getReportById).toHaveBeenCalledWith(id);
  });

  it('shows loading without evidence', async () => {
    await start();
    expect(root().querySelector('sm-loading-indicator'))
      .not.toBeNull();
    expect(root().textContent)
      .not.toContain('Authorized evidence text');
  });

  it('renders only permitted evidence fields', async () => {
    await start();

    await respond({
      ...report,
      rawChat: 'PRIVATE CHAT CONTENT',
    } as AdminReport);

    expect(root().textContent)
      .toContain('Authorized evidence text');
    expect(root().textContent)
      .toContain('Permitted report summary');
    expect(root().textContent)
      .not.toContain('PRIVATE CHAT CONTENT');
  });

  it('blocks anonymous detail access', async () => {
    session.set({ status: 'anonymous' });
    await start();
    expect(getReportById).not.toHaveBeenCalled();
  });

  it('blocks invalid identifiers', async () => {
    params.next(convertToParamMap({ id: 'invalid' }));
    await start();
    expect(getReportById).not.toHaveBeenCalled();
  });

  it('offers only start review for open reports', async () => {
    await start();
    await respond();
    expect(findButton('Start review')).toBeDefined();
    expect(findButton('Resolve report')).toBeUndefined();
    expect(findButton('Dismiss report')).toBeUndefined();
  });

  it('offers decisions only for reviewing reports', async () => {
    await start();
    await respond(reviewing);
    expect(findButton('Start review')).toBeUndefined();
    expect(findButton('Resolve report')).toBeDefined();
    expect(findButton('Dismiss report')).toBeDefined();
  });

  it.each(['Resolved', 'Dismissed'] as const)(
    'makes terminal status %s read-only',
    async caseStatus => {
      await start();
      await respond({ ...report, caseStatus });
      expect(findButton('Start review')).toBeUndefined();
      expect(findButton('Resolve report')).toBeUndefined();
      expect(findButton('Dismiss report')).toBeUndefined();
    },
  );

  it('requires confirmation before start review', async () => {
    await start();
    await respond();
    open();
    expect(startReview).not.toHaveBeenCalled();
  });

  it('cancels without mutation', async () => {
    await start();
    await respond();
    open();
    button('Cancel').click();
    fixture.detectChanges();
    expect(startReview).not.toHaveBeenCalled();
  });

  it('starts review only once and refreshes details', async () => {
    await start();
    await respond();
    open();
    submit();
    button('Confirm action').click();

    expect(startReview).toHaveBeenCalledOnce();
    expect(startReview).toHaveBeenCalledWith(report);

    starts[0].next({
      reportId: id,
      caseStatus: 'Reviewing',
      version: reviewing.version,
    });
    starts[0].complete();

    fixture.detectChanges();

    expect(getReportById).toHaveBeenCalledTimes(2);
    expect(findButton('Resolve report')).toBeUndefined();

    await respond(reviewing);

    expect(findButton('Resolve report')).toBeDefined();
  });

  it('requires a nonblank decision reason', async () => {
    await start();
    await respond(reviewing);
    expect(button('Resolve report').disabled).toBe(true);
    await enterReason('   ');
    expect(button('Resolve report').disabled).toBe(true);
  });

  it.each([
    ['Resolve report', 'Resolved'],
    ['Dismiss report', 'Dismissed'],
  ] as const)(
    'submits %s once and reloads current report',
    async (label, decision) => {
      await start();
      await respond(reviewing);
      await enterReason();

      open(label);
      expect(decideReport).not.toHaveBeenCalled();

      submit();
      button('Confirm action').click();

      expect(decideReport).toHaveBeenCalledOnce();
      expect(decideReport).toHaveBeenCalledWith(
        reviewing, decision, 'Reviewed evidence',
      );

      decisions[0].next({
        decisionId: other,
        reportId: id,
        decision,
        caseStatus: decision,
        decidedAt: '2026-11-24T09:00:00Z',
        version: 'AAAAAAAAAAM=',
      });

      decisions[0].complete();
      fixture.detectChanges();

      expect(getReportById).toHaveBeenCalledTimes(2);

      await respond({
        ...reviewing,
        caseStatus: decision,
        version: 'AAAAAAAAAAM=',
      });

      expect(root().textContent)
        .toContain('Report decision recorded successfully.');
      expect(findButton('Resolve report')).toBeUndefined();
    },
  );

  it.each([409, 503])(
    'requires fresh report details after mutation error %s',
    async status => {
      await start();
      await respond();
      open();
      submit();

      starts[0].error(new HttpErrorResponse({ status }));
      fixture.detectChanges();

      expect(findButton('Start review')).toBeUndefined();
      expect(root().textContent)
        .toContain('Report outcome could not be confirmed');

      button('Reload report details').click();
      fixture.detectChanges();

      expect(getReportById).toHaveBeenCalledTimes(2);
      expect(startReview).toHaveBeenCalledOnce();
    },
  );

  it('clears evidence after logout', async () => {
    await start();
    await respond();

    session.set({ status: 'anonymous' });
    fixture.detectChanges();

    expect(root().textContent)
      .not.toContain('Authorized evidence text');
    expect(findButton('Start review')).toBeUndefined();
  });

  it('discards a confirmation after route change', async () => {
    await start();
    await respond();
    open();

    params.next(convertToParamMap({ id: other }));
    fixture.detectChanges();

    expect(root().querySelector('dialog')?.open).toBe(false);
    expect(getReportById).toHaveBeenLastCalledWith(other);
    expect(startReview).not.toHaveBeenCalled();
  });

  it('cancels pending mutation subscription on logout', async () => {
    await start();
    await respond();
    open();
    submit();

    session.set({ status: 'anonymous' });
    fixture.detectChanges();

    expect(starts[0].observed).toBe(false);
    expect(root().querySelector('dialog')?.open).toBe(false);
  });

  it('cancels unfinished reads on destruction', async () => {
    await start();
    fixture.destroy();
    expect(reads[0].observed).toBe(false);
  });
});