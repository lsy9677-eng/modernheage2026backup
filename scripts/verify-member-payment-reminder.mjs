import assert from 'node:assert/strict';
import {memberPaymentNeedsAttention as needs} from '../member-months.mjs';
import {drawMemberReportCanvas} from '../member-report-export.mjs';
const cases=[
  [
    "Nov active",
    {
      "role": "",
      "status": "남성",
      "paid": [
        true,
        true,
        true,
        true,
        true,
        true,
        true,
        true,
        true,
        true,
        true,
        false
      ]
    },
    {
      "year": 2026,
      "month": 12,
      "lastPaid": 10,
      "monthlyFee": 40000
    },
    true
  ],
  [
    "Oct active",
    {
      "role": "",
      "status": "남성",
      "paid": [
        true,
        true,
        true,
        true,
        true,
        true,
        true,
        true,
        true,
        true,
        false,
        false
      ]
    },
    {
      "year": 2026,
      "month": 12,
      "lastPaid": 9,
      "monthlyFee": 40000
    },
    true
  ],
  [
    "Dec paid",
    {
      "role": "",
      "status": "남성",
      "paid": [
        true,
        true,
        true,
        true,
        true,
        true,
        true,
        true,
        true,
        true,
        true,
        true
      ]
    },
    {
      "year": 2026,
      "month": 12,
      "lastPaid": 11,
      "monthlyFee": 40000
    },
    false
  ],
  [
    "waived",
    {
      "role": "",
      "status": "남성",
      "paid": [
        true,
        true,
        true,
        true,
        true,
        true,
        true,
        true,
        true,
        true,
        true,
        false
      ]
    },
    {
      "year": 2026,
      "month": 12,
      "lastPaid": 10,
      "monthlyFee": 40000,
      "waived": true
    },
    false
  ],
  [
    "treasurer",
    {
      "role": "총무",
      "status": "남성",
      "paid": [
        true,
        true,
        true,
        true,
        true,
        true,
        true,
        true,
        true,
        true,
        true,
        false
      ]
    },
    {
      "year": 2026,
      "month": 12,
      "lastPaid": 10,
      "monthlyFee": 40000
    },
    false
  ],
  [
    "leave",
    {
      "role": "",
      "status": "휴회",
      "paid": [
        true,
        true,
        true,
        true,
        true,
        true,
        true,
        true,
        true,
        true,
        true,
        false
      ]
    },
    {
      "year": 2026,
      "month": 12,
      "lastPaid": 10,
      "monthlyFee": 40000
    },
    false
  ],
  [
    "withdraw",
    {
      "role": "",
      "status": "탈회",
      "paid": [
        true,
        true,
        true,
        true,
        true,
        true,
        true,
        true,
        true,
        true,
        true,
        false
      ]
    },
    {
      "year": 2026,
      "month": 12,
      "lastPaid": 10,
      "monthlyFee": 40000
    },
    false
  ],
  [
    "no fee",
    {
      "role": "",
      "status": "남성",
      "paid": [
        true,
        true,
        true,
        true,
        true,
        true,
        true,
        true,
        true,
        true,
        true,
        false
      ]
    },
    {
      "year": 2026,
      "month": 12,
      "lastPaid": 10,
      "monthlyFee": 0
    },
    false
  ],
  [
    "join Dec",
    {
      "role": "",
      "status": "남성",
      "paid": [
        true,
        true,
        true,
        true,
        true,
        true,
        true,
        true,
        true,
        true,
        true,
        false
      ],
      "joinDate": "2026-12-01"
    },
    {
      "year": 2026,
      "month": 12,
      "lastPaid": 10,
      "monthlyFee": 40000
    },
    false
  ],
  [
    "join tx Dec",
    {
      "role": "",
      "status": "남성",
      "paid": [
        true,
        true,
        true,
        true,
        true,
        true,
        true,
        true,
        true,
        true,
        true,
        false
      ]
    },
    {
      "year": 2026,
      "month": 12,
      "lastPaid": 10,
      "monthlyFee": 40000,
      "joinTransaction": {
        "date": "2026-12-01"
      }
    },
    false
  ],
  [
    "December pause",
    {
      "role": "",
      "status": "남성",
      "paid": [
        true,
        true,
        true,
        true,
        true,
        true,
        true,
        true,
        true,
        true,
        true,
        false
      ],
      "pauseDatePeriods": [
        {
          "startDate": "2026-12-01",
          "returnDate": "2027-01-01"
        }
      ]
    },
    {
      "year": 2026,
      "month": 12,
      "lastPaid": 10,
      "monthlyFee": 40000
    },
    false
  ],
  [
    "pause ended",
    {
      "role": "",
      "status": "남성",
      "paid": [
        true,
        true,
        true,
        true,
        true,
        true,
        true,
        true,
        true,
        true,
        true,
        false
      ],
      "pauseDatePeriods": [
        {
          "startDate": "2026-10-01",
          "returnDate": "2026-11-30"
        }
      ]
    },
    {
      "year": 2026,
      "month": 12,
      "lastPaid": 10,
      "monthlyFee": 40000
    },
    true
  ],
  [
    "November paid",
    {
      "role": "",
      "status": "남성",
      "paid": [
        true,
        true,
        true,
        true,
        true,
        true,
        true,
        true,
        true,
        true,
        true,
        false
      ]
    },
    {
      "year": 2026,
      "month": 11,
      "lastPaid": 10,
      "monthlyFee": 40000
    },
    false
  ],
  [
    "no history",
    {
      "role": "",
      "status": "남성",
      "paid": []
    },
    {
      "year": 2026,
      "month": 12,
      "lastPaid": -1,
      "monthlyFee": 40000
    },
    false
  ]
];
for (const [name,mem,opts,want] of cases) { const before=JSON.stringify(mem); assert.equal(needs(mem,opts),want,name); assert.equal(JSON.stringify(mem),before,'no member mutation'); }
const fill=[],texts=[];const ctx={font:'',fillStyle:'',measureText(t){return{width:Array.from(t).reduce((n,c)=>n+(/[가-힣]/.test(c)?15:7),0)}},scale(){},fillRect(...a){fill.push([this.fillStyle,...a])},fillText(t,...args){texts.push([t,this.fillStyle,this.font,...args])}};
const mk=(t,c=false)=>({colSpan:1,innerText:t,classList:{contains:cls=>c&&cls==='report-payment-flag-cell'}});
const row=(pending)=>({parentElement:{tagName:'TBODY'},classList:{contains:cls=>pending&&cls==='report-payment-pending'},cells:['1','Test','—','남성','440,000원','0원','0원',pending?'! 11월\\n납부 필요':'12월'].map((t,i)=>mk(t.replace('\\n','\n'),pending&&i===7))});
drawMemberReportCanvas({table:{rows:[row(true),row(false)]},title:'test',subtitle:'test',canvas:{getContext:()=>ctx}});
assert.ok(fill.some(a=>a[0]==='#fff4d6'));assert.ok(fill.some(a=>a[0]==='#ffe6a7'));assert.ok(texts.some(a=>a[0]==='납부 필요'&&a[1]==='#684100'));assert.ok(texts.some(a=>a[0]==='12월'&&a[1]==='#15253b'));
console.log('Payment reminder cases and PNG drawing passed:',cases.length);
