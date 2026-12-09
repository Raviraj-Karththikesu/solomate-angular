import { describe, expect, it } from 'vitest';
import { parseReportDetail } from './admin-reports.models';

const base = {
  reportId: 'bc7cb847-1ae0-4e35-829b-ca9806e7267d',
  origin: 'ConnectMe',
  category: 'Harassment',
  caseStatus: 'Open',
  createdAt: '2026-12-09T18:11:18.1307623Z',
  messageId: null,
  permittedEvidenceSummary: 'Kept sending rude messages',
  evidence: [],
  version: 'AAAAAAAAB/k=',
};

describe('report people', () => {

  it('shows who sent the report and who it is about', () => {
    const report = parseReportDetail({
      ...base,
      reporterUserId: 'bb7ad5f3-757e-437c-b5b0-de25ced02b34',
      reporterName: 'Team Traveler',
      reportedUserId: 'c04aa4d5-377e-4815-b48c-f6fa811491f1',
      reportedUserName: 'ravi',
    });
    expect(report.permittedEvidenceSummary).toBe('Kept sending rude messages');
    expect(report.reporterName).toBe('Team Traveler');
    expect(report.reportedUserId).toBe('c04aa4d5-377e-4815-b48c-f6fa811491f1');
    expect(report.reportedUserName).toBe('ravi');
  });

  it('works with an older server and ignores malformed people', () => {
    const older = parseReportDetail(base);
    expect(older.reportedUserId).toBeUndefined();
    const bad = parseReportDetail({ ...base, reportedUserId: 'not-an-id', reporterName: 42 });
    expect(bad.reportedUserId).toBeUndefined();
    expect(bad.reporterName).toBeUndefined();
  });

});
