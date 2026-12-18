export function reportExportName(kind,year,month='all') {
    const value=String(year);
    if (!/^20\d{2}$/.test(value)) throw new Error('보고서 연도를 확인해 주세요.');
    if (kind==='audit') return `${value}년도_감사승인보고서`;
    if (kind==='settlement') return `${value}년도${/^(0[1-9]|1[0-2])$/.test(month)?'_'+month+'월':''}_결산통계보고서`;
    throw new Error('보고서 종류를 확인해 주세요.');
}
export function showReportExportName(viewer,name) {
    const doc=viewer.ownerDocument;
    viewer.dataset.originalExportTitle??=doc.title;
    viewer.dataset.exportName=name;
    doc.title=name;
    return name;
}
export function resetReportExportName(viewer) {
    const doc=viewer.ownerDocument;
    if(viewer.dataset.exportName===doc.title && viewer.dataset.originalExportTitle!==undefined)
        doc.title=viewer.dataset.originalExportTitle;
    delete viewer.dataset.exportName;
    delete viewer.dataset.originalExportTitle;
}
