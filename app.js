(() => {
  'use strict';
  const DATA_URL = './data.json';
  const CACHE_KEY = 'central_karaj_doctor_dashboard_last_data_v1';
  const CURRENT_MONTH_KEY = 'central_karaj_doctor_dashboard_month_v1';
  const monthOrder = ['03','04','05','06','07','08','09','10','11','12'];
  let appData = null;
  let currentMonth = localStorage.getItem(CURRENT_MONTH_KEY) || '04';
  let deferredInstall = null;

  const $ = s => document.querySelector(s);
  const fa = v => new Intl.NumberFormat('fa-IR').format(Math.round(Number(v)||0));
  const rial = v => `${fa(v)} ریال`;
  const toman = v => `${fa((Number(v)||0)/10)} تومان`;
  const esc = v => String(v ?? '').replace(/[&<>'"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[c]));
  const num = v => Number(v)||0;

  function sums(rows=[]) {
    return rows.reduce((a,r) => {
      a.revenue += num(r.revenue); a.cost += num(r.cost); a.profit += num(r.profit);
      a.doctor += num(r.doctorShare); a.clinic += num(r.clinicShare); return a;
    }, {revenue:0,cost:0,profit:0,doctor:0,clinic:0});
  }
  function selectedMonth() { return appData?.months?.find(m => m.id === currentMonth) || appData?.months?.find(m => m.published) || appData?.months?.[0]; }
  function deduction(month) { const d=month?.deduction||{}; return num(d.purchase)*(1-num(d.discount)); }
  function setStatus(text, error=false) { const e=$('#syncStatus'); e.classList.toggle('error', error); e.lastChild.textContent=text; }
  function showToast(text='اطلاعات جدید منتشر شد') { const t=$('#updateToast'); t.textContent=text; t.classList.add('show'); setTimeout(()=>t.classList.remove('show'),2600); }
  function formatDate(iso) { if(!iso) return '—'; try { return new Date(iso).toLocaleString('fa-IR',{dateStyle:'medium',timeStyle:'short'}); } catch { return iso; } }

  async function fetchData({manual=false}={}) {
    setStatus('در حال بررسی نسخه جدید…');
    try {
      const response = await fetch(`${DATA_URL}?v=${Date.now()}`, {cache:'no-store', headers:{'Accept':'application/json'}});
      if(!response.ok) throw new Error(`HTTP ${response.status}`);
      const incoming = await response.json();
      const previousVersion = appData?.version || JSON.parse(localStorage.getItem(CACHE_KEY)||'null')?.version;
      validateData(incoming);
      appData = incoming;
      localStorage.setItem(CACHE_KEY, JSON.stringify(incoming));
      setStatus('به‌روزرسانی خودکار فعال است');
      render();
      if(previousVersion && String(previousVersion)!==String(incoming.version)) showToast();
      else if(manual) showToast('اطلاعات بررسی شد؛ آخرین نسخه فعال است');
      return true;
    } catch (err) {
      const cached = localStorage.getItem(CACHE_KEY);
      if(cached) {
        try { appData = JSON.parse(cached); validateData(appData); setStatus('نمایش آخرین نسخه ذخیره‌شده', true); render(); return false; } catch {}
      }
      setStatus('دریافت اطلاعات ناموفق بود', true);
      $('#emptyState').hidden=false; $('#reportContent').hidden=true;
      return false;
    }
  }
  function validateData(data) {
    if(!data || !Array.isArray(data.months) || !data.version) throw new Error('ساختار داده معتبر نیست');
    for(const m of data.months) {
      if(!monthOrder.includes(m.id) || !Array.isArray(m.rows)) throw new Error('ماه یا ردیف نامعتبر');
      for(const r of m.rows) {
        for(const k of ['item','revenue','cost','profit','doctorShare','clinicShare']) if(!(k in r)) throw new Error('ردیف ناقص');
      }
    }
  }

  function renderMonths() {
    const wrap=$('#months');
    wrap.innerHTML=appData.months.map(m => `<button class="month-btn ${m.id===currentMonth?'active':''} ${m.published?'':'unpublished'}" data-month="${m.id}"><strong>${esc(m.name)}</strong><small>${m.locked?'نهایی و قفل':m.published?'منتشرشده':'منتشر نشده'}</small></button>`).join('');
    wrap.querySelectorAll('.month-btn').forEach(b=>b.addEventListener('click',()=>{currentMonth=b.dataset.month;localStorage.setItem(CURRENT_MONTH_KEY,currentMonth);render();}));
  }
  function render() {
    if(!appData) return;
    if(!appData.months.some(m=>m.id===currentMonth)) currentMonth=appData.months.find(m=>m.published)?.id||'03';
    renderMonths();
    const m=selectedMonth(); const rows=m.rows||[]; const s=sums(rows); const invoices=new Set(rows.map(r=>String(r.invoice||'')).filter(Boolean));
    $('#heroMonth').textContent=`${m.name} ۱۴۰۵`; $('#heroRows').textContent=rows.length?`${fa(rows.length)} ردیف`:'—'; $('#heroUpdated').textContent=formatDate(appData.updatedAt);
    $('#pageTitle').textContent=`گزارش ${m.name} ۱۴۰۵`; const dates=rows.map(r=>r.date).filter(Boolean).sort();
    $('#pageSubtitle').textContent=dates.length?`بازه ثبت‌شده: ${dates[0]} تا ${dates[dates.length-1]} • ${fa(invoices.size)} فاکتور`:'هنوز داده‌ای برای این ماه منتشر نشده است.';
    $('#versionBadge').textContent=`نسخه ${appData.version}`; $('#footerVersion').textContent=`نسخه داده: ${appData.version}`;
    const has=rows.length>0; $('#emptyState').hidden=has; $('#reportContent').hidden=!has; if(!has)return;
    renderKpis(m,s); renderComposition(m,s); renderDetails(m); fillDateFilter(rows);
  }
  function renderKpis(m,s) {
    const ded=deduction(m), final=s.doctor-ded;
    const cards=[
      ['۱','فروش کل خدمات',s.revenue,'مرحله ۱','تمام مبالغ دریافتی خدمات','#3b82f6','#eef5ff',false],
      ['۲','هزینه مستقیم',s.cost,'مرحله ۲','کیت، واکسن، دارو و مواد مصرفی','#ef6b81','#fff0f3',false],
      ['۳','سود قابل تقسیم',s.profit,'مرحله ۳','فروش منهای هزینه مستقیم','#14b8a6','#e8fbf8',false],
      ['۴','سهم پزشک',s.doctor,'مرحله ۴','پنجاه درصد سود واقعی','#7666f6','#f2f0ff',false],
      ['✓','پرداخت نهایی',final,'مبلغ تسویه',ded?`پس از کسر ${rial(ded)}`:'بدون کسور ثبت‌شده','#7dd3fc','#eaf7ff',true]
    ];
    $('#kpis').innerHTML=cards.map(c=>`<article class="kpi ${c[7]?'final':''}" style="--accent:${c[5]};--pale:${c[6]}"><div class="kpi__head"><div class="kpi__label"><span class="kpi__icon">${c[0]}</span>${c[1]}</div><span class="kpi__step">${c[3]}</span></div><div class="kpi__value"><b>${fa(c[2])} ریال</b><span>معادل ${toman(c[2])}</span></div><div class="kpi__formula">${esc(c[4])}</div></article>`).join('');
  }
  function renderComposition(m,s) {
    const revenue=s.revenue||1, costDeg=Math.min(360,Math.max(0,s.cost/revenue*360)), profitDeg=Math.min(360-costDeg,Math.max(0,s.profit/revenue*360));
    $('#donut').style.background=`conic-gradient(var(--rose) 0 ${costDeg}deg,var(--teal) ${costDeg}deg ${costDeg+profitDeg}deg,#f8c35a ${costDeg+profitDeg}deg 360deg)`;
    $('#profitPercent').textContent=`${fa(s.revenue?s.profit/s.revenue*100:0)}٪`;
    const legends=[['#ef6b81','هزینه مستقیم',s.cost],['#14b8a6','سود قابل تقسیم',s.profit],['#f8c35a','سهم کلینیک از سود',s.clinic]];
    $('#legend').innerHTML=legends.map(x=>`<div class="legend-row"><span class="legend-dot" style="--c:${x[0]}"></span><span>${x[1]}</span><strong>${rial(x[2])}</strong></div>`).join('');
    const ded=deduction(m), final=s.doctor-ded;
    const steps=[['۱','مبلغ دریافتی خدمات','شروع محاسبه',s.revenue],['۲','کسر هزینه مستقیم','هزینه‌های واقعی هر خدمت',-s.cost],['۳','سود قابل تقسیم','مانده پس از هزینه',s.profit],['۴','سهم پزشک ۵۰٪','تقسیم مساوی سود',s.doctor],['۵','کسورات پزشک',ded?'خرید شخصی پس از تخفیف':'بدون کسور',-ded]];
    $('#settlementSteps').innerHTML=steps.map(x=>`<div class="step"><span class="step__n">${x[0]}</span><div><b>${x[1]}</b><small>${x[2]}</small></div><span class="step__value" style="color:${x[3]<0?'#c54f65':'#233a61'}">${x[3]<0?'− ':''}${rial(Math.abs(x[3]))}</span></div>`).join('');
    $('#finalPayment').textContent=rial(final); $('#finalPaymentToman').textContent=`معادل ${toman(final)}`;
  }
  function fillDateFilter(rows) {
    const select=$('#dateFilter'), old=select.value, dates=[...new Set(rows.map(r=>r.date).filter(Boolean))].sort();
    select.innerHTML='<option value="">همه تاریخ‌ها</option>'+dates.map(d=>`<option value="${esc(d)}">${esc(d)}</option>`).join(''); if(dates.includes(old))select.value=old;
  }
  function renderDetails() {
    const m=selectedMonth(), q=($('#searchInput').value||'').trim().toLowerCase(), date=$('#dateFilter').value;
    let rows=(m.rows||[]).filter(r=>(!date||r.date===date)&&(!q||String(r.item||'').toLowerCase().includes(q)||String(r.invoice||'').toLowerCase().includes(q)));
    $('#detailCount').textContent=`${fa(rows.length)} ردیف نمایش داده می‌شود`;
    if(!rows.length){$('#details').innerHTML='<div class="empty-state"><h3>ردیفی پیدا نشد</h3><p>فیلترها را تغییر دهید.</p></div>';return;}
    const s=sums(rows);
    const body=rows.map(r=>`<tr><td>${esc(r.date)}</td><td>${esc(r.weekday||'—')}</td><td>${esc(r.invoice||'—')}</td><td class="item">${esc(r.item)}</td><td>${fa(r.qty)}</td><td class="money">${fa(r.revenue)}</td><td class="money">${fa(r.cost)}</td><td class="money">${fa(r.profit)}</td><td class="money">${fa(r.doctorShare)}</td><td class="money">${fa(r.clinicShare)}</td></tr>`).join('');
    $('#details').innerHTML=`<div class="table-wrap"><table class="data-table"><thead><tr><th>تاریخ</th><th>روز</th><th>شماره فاکتور</th><th>شرح خدمت</th><th>تعداد</th><th>مبلغ دریافتی</th><th>هزینه کل</th><th>سود واقعی</th><th>سهم پزشک</th><th>سهم کلینیک</th></tr></thead><tbody>${body}<tr class="total-row"><td colspan="5">جمع ردیف‌های نمایش‌داده‌شده</td><td class="money">${fa(s.revenue)}</td><td class="money">${fa(s.cost)}</td><td class="money">${fa(s.profit)}</td><td class="money">${fa(s.doctor)}</td><td class="money">${fa(s.clinic)}</td></tr></tbody></table></div>`;
  }
  function exportCsv() {
    const m=selectedMonth(); if(!m?.rows?.length)return;
    const headers=['تاریخ','روز هفته','شماره فاکتور','شرح خدمت','تعداد','مبلغ دریافتی ریال','هزینه کل ریال','سود واقعی ریال','سهم پزشک ریال','سهم کلینیک ریال'];
    const csv=[headers,...m.rows.map(r=>[r.date,r.weekday||'',r.invoice||'',r.item,r.qty,r.revenue,r.cost,r.profit,r.doctorShare,r.clinicShare])].map(row=>row.map(v=>`"${String(v??'').replace(/"/g,'""')}"`).join(',')).join('\r\n');
    const blob=new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8'}),a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=`گزارش_${m.name}_۱۴۰۵.csv`;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
  }

  $('#refreshBtn').addEventListener('click',()=>fetchData({manual:true})); $('#exportBtn').addEventListener('click',exportCsv); $('#searchInput').addEventListener('input',renderDetails); $('#dateFilter').addEventListener('change',renderDetails);
  window.addEventListener('focus',()=>fetchData()); document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')fetchData();}); setInterval(()=>fetchData(),120000);
  window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();deferredInstall=e;$('#installBtn').hidden=false;});
  $('#installBtn').addEventListener('click',async()=>{const isiOS=/iphone|ipad|ipod/i.test(navigator.userAgent);if(isiOS){$('#iosDialog').showModal();return;}if(deferredInstall){deferredInstall.prompt();await deferredInstall.userChoice;deferredInstall=null;$('#installBtn').hidden=true;}}); $('.dialog-close').addEventListener('click',()=>$('#iosDialog').close());
  if(/iphone|ipad|ipod/i.test(navigator.userAgent) && !window.navigator.standalone) $('#installBtn').hidden=false;
  if('serviceWorker' in navigator) window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js').catch(()=>{}));
  fetchData();
})();
