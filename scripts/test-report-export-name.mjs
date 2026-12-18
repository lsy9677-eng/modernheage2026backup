import test from 'node:test';
import assert from 'node:assert/strict';
import {reportExportName,showReportExportName,resetReportExportName} from '../report-export-name.mjs';
test('distinct report and month-specific basenames, preserving the app title when closed',()=>{
 const doc={title:'모던테니스 | 회계 관리'};
 const viewer={ownerDocument:doc,dataset:{}}, audit={ownerDocument:doc,dataset:{}};
 const settlement=reportExportName('settlement',2026);
 assert.equal(settlement,'2026년도_결산통계보고서');
 assert.equal(reportExportName('settlement','2026','12'),'2026년도_12월_결산통계보고서');
 assert.equal(showReportExportName(viewer,settlement),settlement);
 resetReportExportName(audit);
 assert.equal(doc.title,settlement);
 resetReportExportName(viewer);
 assert.equal(doc.title,'모던테니스 | 회계 관리');
 assert.equal(showReportExportName(audit,reportExportName('audit',2026)),'2026년도_감사승인보고서');
 resetReportExportName(audit);
 assert.equal(doc.title,'모던테니스 | 회계 관리');
});
