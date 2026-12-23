// Draw from the same report table as print and XLSX, not from the scrolled viewport.
const columnWidths = [50, 113, 119, 172, 105, 101, 105, 91];
const width = 904;
const gutter = 24;
const bodyFont = 15;
const lineHeight = 20;
const ink = '#15253b';
const muted = '#475870';
const font = 'Pretendard Variable, Malgun Gothic, Apple SD Gothic Neo, system-ui, sans-serif';
const fontStyle = (size, bold) => `${bold ? 700 : 400} ${size}px ${font}`;

function wrapCell(ctx, value, width) {
    return String(value ?? '').split('\n').flatMap(line => {
        let current = '';
        const lines = [];
        for (const char of line) {
            if (current && ctx.measureText(current + char).width > width) {
                lines.push(current.trimEnd());
                current = char.trimStart();
            } else current += char;
        }
        return [...lines, current];
    });
}

function getReportRows(table) {
    return Array.from(table.rows, (row, index) => ({
        kind: row.parentElement.tagName === 'THEAD' ? 'head' : row.parentElement.tagName === 'TFOOT' ? 'total' : index % 2 ? 'body' : 'alt',
        pending: row.classList?.contains('report-payment-pending') || false,
        cells: Array.from(row.cells, cell => ({ span: cell.colSpan, text: cell.innerText.trim(), pending: cell.classList?.contains('report-payment-flag-cell') || false }))
    }));
}

export function drawMemberReportCanvas({table, title, subtitle, canvas = document.createElement('canvas')}) {
    const ctx = canvas.getContext('2d', {alpha:false});
    if (!ctx) throw new Error('캔버스를 준비하지 못했습니다.');
    const sourceRows = getReportRows(table);
    const rows = sourceRows.map(row => {
        let col = 0;
        const cells = row.cells.map(cell => {
            const start = col;
            col += cell.span;
            const cellWidth = columnWidths.slice(start,col).reduce((a,b)=>a+b,0);
            const bold = row.kind === 'head' || row.kind === 'total' || start === 1 || cell.pending;
            ctx.font = fontStyle(bodyFont,bold);
            return {start, width:cellWidth, bold, pending:cell.pending, lines:wrapCell(ctx,cell.text,cellWidth-16)};
        });
        return {kind:row.kind, pending:row.pending, cells, height:Math.max(34,Math.max(...cells.map(cell=>cell.lines.length))*lineHeight+12)};
    });
    const top = 112;
    const height = top + rows.reduce((sum,row)=>sum+row.height,0) + 28;
    // Cap pixels and edge length so a full roster stays within mobile canvas limits.
    const scale = Math.min(2480/width, 8190/height, Math.sqrt(14_000_000/(width*height)));
    canvas.width = Math.floor(width*scale);
    canvas.height = Math.floor(height*scale);
    ctx.scale(scale,scale);
    ctx.fillStyle = '#fff';
    ctx.fillRect(0,0,width+1,height+1);
    ctx.fillStyle = '#1f55a6';
    ctx.fillRect(gutter,24,32,4);
    ctx.textBaseline = 'middle';
    ctx.font = fontStyle(27,true);
    ctx.fillStyle = ink;
    ctx.fillText(title,gutter,54);
    ctx.font = fontStyle(14,false);
    ctx.fillStyle = muted;
    ctx.fillText(subtitle,gutter,85);
    let y = top;
    for (const row of rows) {
        const heading = row.kind === 'head';
        const total = row.kind === 'total';
        ctx.fillStyle = heading ? '#e9f0fa' : total ? '#eaf2ff' : row.pending ? '#fff4d6' : row.kind === 'alt' ? '#f8fafc' : '#fff';
        ctx.fillRect(gutter,y,width-2*gutter,row.height);
        if (row.pending) { ctx.fillStyle='#c58a16'; ctx.fillRect(gutter,y,4,row.height); }
        ctx.fillStyle = '#d7e0eb';
        ctx.fillRect(gutter,y+row.height-1,width-2*gutter,1);
        let x = gutter;
        for (const cell of row.cells) {
            const money = !heading && [4,5,6].includes(cell.start);
            const left = !heading && [1,2,3].includes(cell.start);
            ctx.textAlign = money ? 'right' : left ? 'left' : 'center';
            ctx.font = fontStyle(bodyFont,cell.bold);
            if (cell.pending) { ctx.fillStyle='#ffe6a7'; ctx.fillRect(x,y,cell.width,row.height-1); }
            ctx.fillStyle = cell.pending ? '#684100' : !heading && cell.start === 5 && !/^(—|0원)$/.test(cell.lines[0]) ? '#a22535' : ink;
            const textX = money ? x+cell.width-8 : left ? x+8 : x+cell.width/2;
            const lineTop = y+(row.height-(cell.lines.length-1)*lineHeight)/2;
            cell.lines.forEach((line,i)=>ctx.fillText(line,textX,lineTop+i*lineHeight));
            x += cell.width;
        }
        y += row.height;
    }
    return canvas;
}

export async function saveMemberReportPng({table, title, subtitle, filename}) {
    if (document.fonts) await document.fonts.ready;
    const canvas = drawMemberReportCanvas({table,title,subtitle});
    try {
        const blob = await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
        if (!blob || !blob.size) throw new Error('이미지 파일을 만들지 못했습니다.');
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = filename;
        document.body.append(link);
        try { link.click(); } finally {
            link.remove();
            setTimeout(()=>URL.revokeObjectURL(url),30_000);
        }
    } finally {
        canvas.width = canvas.height = 1;
    }
}
