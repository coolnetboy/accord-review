// Embedded in the downloaded HTML. No external fonts, stylesheets or scripts.
export const reportStyle=`
:root{--ink:#172944;--blue:#2955cb;--muted:#5b6f89;--line:#e1e8f1;--pale:#f2f6ff;color:var(--ink);font:15px/1.72 "Segoe UI","PingFang SC","Microsoft YaHei",sans-serif;overflow-wrap:anywhere;font-variant-numeric:tabular-nums}
*{box-sizing:border-box}
body,h1,h2,h3,h4,p,figure,blockquote{margin:0}
body{background:#edf1f7;padding:36px 24px}
main{max-width:988px;margin:auto}
a{color:var(--blue);text-decoration:none}
a:hover{text-decoration:underline}
.sheet{background:white;border:1px solid #dfe6f2;border-radius:18px;padding:38px 50px 44px;margin-bottom:26px;box-shadow:0 8px 25px #223f6807;scroll-margin-top:18px}
.sheet:target{box-shadow:0 0 0 2px #759bfd}
.home{border-top:5px solid var(--blue)}
header,.between,.entry-title,.conclusion,.meta,.logo,.legend,.event-head{display:flex;align-items:center;gap:12px}
header,.between{justify-content:space-between}
header,.folio{padding-bottom:18px;border-bottom:1px solid var(--line)}
.logo{font-weight:750;letter-spacing:.065em;gap:10px}
.logo span{display:grid;place-items:center;background:var(--blue);color:white;border-radius:8px;width:29px;height:29px;font:bold 20px Arial}
small,.meta,.site,.task,figcaption,footer{font-size:13px;color:var(--muted)}
.cover{position:relative;isolation:isolate;padding:36px 0 28px}
.ribbon{position:absolute;z-index:-1;width:40%;right:0;top:12%;height:80%;fill:none;stroke:#7498f0;stroke-width:.7;opacity:.65}
.kicker{font-weight:700;font-size:14px;letter-spacing:.14em;color:var(--blue)}
h1,h2{line-height:1.38;letter-spacing:-.025em}
h1{font-size:36px;margin:8px 0 12px;width:65%}
.meta{flex-wrap:wrap;gap:8px 22px}.meta strong{color:#365174}
.site{margin-top:6px}
.metrics{display:grid;grid-template-columns:repeat(5,1fr);gap:14px;border-top:1px solid var(--line);padding:22px 0 15px}
.metrics>div+div{border-left:1px solid var(--line);padding-left:22px}
.metrics strong{display:block;font-size:28px;line-height:1.45}
.metrics em{font-style:normal;color:var(--muted);font-weight:500;font-size:.7em}
.percent{color:var(--blue)}
.track{display:flex;height:9px;overflow:hidden;border-radius:20px}
.track i+i{border-left:2px solid white}
.legend{flex-wrap:wrap;gap:5px 23px;margin:12px 0 22px;font-size:13px;color:var(--muted)}
.legend b{color:var(--ink);margin-left:3px}
.legend i{display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:6px}
.conclusion{padding:13px 16px;border-radius:10px;background:var(--pale);font-size:14px;flex-wrap:wrap;color:#34507d}
.conclusion span:last-child{margin-left:auto;font-size:13px}
h2{font-size:22px}h3{font-size:16px;margin:20px 0 6px}h3 small{margin-left:8px;font-weight:400}
#index,.signs{margin-top:34px;scroll-margin-top:20px}
table{width:100%;table-layout:fixed;border-collapse:collapse;text-align:left;font-size:14px;margin:16px 0 0}
tr{border-bottom:1px solid var(--line)}
th{color:var(--muted);font-size:13px;background:#f4f7fc;font-weight:500}
th,td{padding:12px 10px}
th:first-child{width:10%}th:nth-child(3){width:15%}th:nth-child(4){width:17%}th:last-child{width:13%}
td:first-child a,.code{font-weight:650;color:var(--blue)}
td:nth-child(2) a{color:var(--ink);font-weight:550;display:block}
td:nth-child(3),td:nth-child(4){font-size:13px;color:var(--muted)}
.state{padding:4px 9px;border-radius:6px;font-weight:600;font-size:12px;color:#546983;background:#edf2f7;white-space:nowrap}
.passed{color:#04745e;background:#e1f6ef}.retest{color:#2657cf;background:#edf2ff}.issue{color:#ae4025;background:#fff0e8}.doing{color:#965d07;background:#fff5d9}.ready{color:#7555aa;background:#f1ebff}
.signature{padding:14px 18px;background:#f5f8ff;margin-top:16px;border-radius:10px}
.signature h3{margin-top:0}
.folio a{white-space:nowrap;font-size:13px}
.entry-title{margin:24px 0 12px}
.entry-title h2{flex:1;font-size:24px}
.entry-title .state{font-size:14px}
.code{font-size:18px;letter-spacing:.04em}
.copy{white-space:pre-wrap}
.criteria{border-left:3px solid #426ceb;padding:12px 20px;background:#f3f7ff;margin:18px 0}
.criteria h3{margin:0;color:#264caa}
ol{margin:5px 0 0;padding-left:1.6em}li::marker{color:var(--blue);font-weight:bold}
figure{margin:18px auto;text-align:center}
img{display:block;width:auto;max-width:100%;max-height:80vh;margin:auto;border:1px solid var(--line);border-radius:8px;object-fit:contain}
figcaption{margin-top:6px}
.history{padding-top:20px;margin-top:24px;border-top:1px solid var(--line)}
.event{border-left:2px solid #dbe5fd;padding:0 0 0 20px;margin:18px 0}
.event-head{flex-wrap:wrap;color:#516789;font-size:13px;gap:5px 14px;margin-bottom:7px}
.event-head b{color:var(--blue);font-size:15px}
.event-head small{margin-left:auto}.event-head strong{color:#a54a20}
blockquote{background:#f4f7fc;padding:8px 13px;border-radius:4px;margin:6px 0;color:#556d8f;font-size:.93em}
footer{text-align:center;margin-top:25px}
.jump{position:fixed;bottom:22px;right:18px;background:#224bcc;color:white;border-radius:24px;padding:8px 17px;font-size:13px;box-shadow:0 4px 12px #1244ab28}
@media screen and (max-width:1190px){
 .jump{display:none}
 .folio{position:sticky;top:0;background:white;z-index:1;padding:10px 0}
 .folio small{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
}
@media screen and (max-width:760px){
 body{padding:12px 9px 64px}
 :root{font-size:14px}.sheet{padding:20px 16px;margin-bottom:14px;border-radius:12px}
 h1{font-size:26px;width:100%}.ribbon{width:57%;opacity:.16}h2,.entry-title h2{font-size:19px}
 .cover{padding:24px 0 18px}.meta{gap:5px 12px}.metrics{grid-template-columns:repeat(3,1fr);padding-top:16px}
 .metrics>div+div{padding-left:0;border:0}.metrics strong{font-size:23px}
 .conclusion{padding:9px 12px;gap:4px 12px}.conclusion span:last-child{margin:0}
 .legend{gap:5px 12px}
 th:nth-child(3),td:nth-child(3),th:nth-child(4),td:nth-child(4){display:none}
 th:first-child{width:18%}th:last-child{width:24%;text-align:right}td:last-child{text-align:right}
 td,th{padding:10px 3px;font-size:13px}
 .entry-title{gap:7px;flex-wrap:wrap;margin-top:15px}.entry-title h2{order:1;flex-basis:100%}
 .entry-title small{margin-right:auto}.entry-title .state{font-size:12px}
 .event{padding-left:12px}
 .criteria{padding:10px 12px}.event-head small{margin:0}.event-head{gap:3px 8px}
 .logo{font-size:13px;gap:5px}.logo span{width:23px;height:23px;font-size:17px}
 small,.meta,figcaption,.task,footer{font-size:12px}
}
@page{
 size:A4 portrait;margin:15mm 15mm 16mm;
 @bottom-left{content:"合见 ACCORD     /     项目验收报告";font:8pt "Microsoft YaHei",sans-serif;color:#72829b}
 @bottom-right{content:counter(page) "   /   " counter(pages);font:9pt "Segoe UI",sans-serif;color:#536987}
}
@media print{
 *{print-color-adjust:exact;-webkit-print-color-adjust:exact}
 :root{font-size:10pt;line-height:1.55}
 body,.sheet{padding:0;margin:0;background:white;border:0;box-shadow:none!important}
 main{max-width:100%}.screen,.folio a{display:none}
 h1{font-size:21pt;margin:1mm 0 2mm}h2,.entry-title h2{font-size:14pt}
 header,.folio{padding-bottom:2mm}.cover{padding:4mm 0}
 .kicker,h3,.event-head b{font-size:10pt}
 .meta,.site,small,.legend,.task,.conclusion,.conclusion span:last-child,figcaption,footer{font-size:8.5pt}
 .logo{font-size:10pt}.logo span{width:20px;height:20px;font-size:14px;border-radius:5px}
 .metrics{padding:3mm 0;gap:3mm}.metrics strong{font-size:15pt}.metrics>div+div{padding-left:4mm}
 .track{height:5px}.legend{margin:2mm 0 3mm}.conclusion{padding:2mm 3mm}
 #index,.signs{margin-top:4mm}table{margin-top:2mm;font-size:9pt}th,td,td:nth-child(3),td:nth-child(4){padding:1mm 2mm;font-size:9pt}
 .state,.entry-title .state{font-size:8pt;padding:.45mm 1.5mm}
 thead{display:table-header-group}tr,figure,.entry-title,.event-head,.metrics,.conclusion,.task,.folio,.legend{break-inside:avoid}
 h1,h2,h3,h4,.between,.folio,.entry-title,.event-head,.task,.history{break-after:avoid}
 article.sheet{margin-top:7mm;border-top:1px solid var(--line);padding-top:5mm}
 .home+article.sheet,article.illustrated{break-before:page;margin:0;padding:0;border-top:0}
 .entry-title{margin:4mm 0 3mm}.code{font-size:12pt}h3{margin:3mm 0 1mm}
 .criteria{margin:3mm 0;padding:2mm 4mm}
 .history{margin-top:4mm;padding-top:3mm}
 .event{margin:3mm 0;padding-left:4mm}.event-head{margin-bottom:1mm;font-size:9pt}
 p,li,blockquote{orphans:2;widows:2}
 img{max-width:100%;max-height:172mm;border-radius:1mm}
 figure{margin:3mm 0}figcaption{margin:1mm 0 0}
 footer{margin:4mm 0 0;break-before:avoid}
}
`
