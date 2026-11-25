import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { defer, map } from 'rxjs';
import { API_CONFIG, buildApiUrl } from '../../../core/config/api.config';
import { AuthService } from '../../../core/services/auth.service';
import { ROLES } from '../../../core/models/auth.models';
import { type AdminReport, type AdminReportQuery, type ReportDecision, validReportId, validateReportQuery, parseReportPage, parseReportDetail, createStartReview, createReportDecision, parseStartResult, parseDecisionResult } from './admin-reports.models';
@Injectable({providedIn:'root'})
export class AdminReportsService {
 private readonly http=inject(HttpClient); private readonly config=inject(API_CONFIG); private readonly auth=inject(AuthService);
 private requireAdmin() { const s=this.auth.currentState(); if(s.status!=='authenticated' || s.user.role!==ROLES.administrator) throw new Error('Administrator session required.'); }
 private url(...parts:string[]) { return buildApiUrl(this.config,'v1','admin','reports',...parts); }
 getReports(q:AdminReportQuery) { return defer(()=>{this.requireAdmin();validateReportQuery(q);let params=new HttpParams().set('page',q.page).set('pageSize',q.pageSize).set('sort',q.sort); if(q.origin?.trim()) params=params.set('origin',q.origin.trim()); if(q.category?.trim()) params=params.set('category',q.category.trim()); if(q.caseStatus) params=params.set('caseStatus',q.caseStatus); return this.http.get<unknown>(this.url(),{params}).pipe(map(parseReportPage),map(p=>{if(p.page!==q.page || p.pageSize!==q.pageSize) throw new Error('Unexpected report page.');return p;}));}); }
 getReportById(id:string) {return defer(()=>{this.requireAdmin();if(!validReportId(id)) throw new Error('Invalid report identifier.');return this.http.get<unknown>(this.url(id)).pipe(map(parseReportDetail),map(r=>{if(r.reportId.toLowerCase()!==id.toLowerCase()) throw new Error('Unexpected report.');return r;}));});}
 startReview(r:AdminReport) {return defer(()=>{this.requireAdmin();const body=createStartReview(r);return this.http.post<unknown>(this.url(r.reportId,'start-review'),body).pipe(map(parseStartResult),map(x=>{if(x.reportId.toLowerCase()!==r.reportId.toLowerCase() || x.version===r.version) throw new Error('Unexpected review result.');return x;}));});}
 decideReport(r:AdminReport,d:ReportDecision,reason:string) {return defer(()=>{this.requireAdmin();const body=createReportDecision(r,d,reason);return this.http.post<unknown>(this.url(r.reportId,'decisions'),body).pipe(map(parseDecisionResult),map(x=>{if(x.reportId.toLowerCase()!==r.reportId.toLowerCase() || x.version===r.version || x.decision!==d) throw new Error('Unexpected decision result.');return x;}));});}
}