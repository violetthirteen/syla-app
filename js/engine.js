/* ==========================================================================
   engine.js — "Otak" aplikasi
   Semua hitungan gizi, kalori, puasa, proyeksi target, laporan.
   Berjalan 100% offline. Tidak ada panggilan jaringan.
   ========================================================================== */

const Engine = (function(){

  const KCAL_PER_KG_FAT = 7700;
  const MIN_CAL = { male:1500, female:1200 };

  /* ---------- Dasar antropometri ---------- */

  function bmi(weightKg, heightCm){
    if(!weightKg || !heightCm) return null;
    const m = heightCm / 100;
    return weightKg / (m*m);
  }

  /* Kategori BMI memakai potongan Asia-Pasifik (lebih relevan untuk Indonesia) */
  function bmiClass(v){
    if(v == null) return { id:'-', label:'—', tone:'green' };
    if(v < 18.5)  return { id:'kurang', label:'Kurang berat', tone:'blue' };
    if(v < 23)    return { id:'normal', label:'Normal', tone:'green' };
    if(v < 25)    return { id:'berlebih', label:'Berlebih', tone:'amber' };
    if(v < 30)    return { id:'obes1', label:'Obesitas I', tone:'red' };
    return { id:'obes2', label:'Obesitas II', tone:'red' };
  }

  /* Mifflin–St Jeor */
  function bmr({ sex, weight, height, age }){
    if(!weight || !height || !age) return null;
    const base = 10*weight + 6.25*height - 5*age;
    return sex === 'male' ? base + 5 : base - 161;
  }

  const ACTIVITY_FACTOR = {
    sedentary: 1.2,
    light:     1.375,
    moderate:  1.55,
    active:    1.725,
    very:      1.9,
  };
  const ACTIVITY_LABEL = {
    sedentary: 'Jarang gerak (kerja duduk)',
    light:     'Ringan (olahraga 1–3x/minggu)',
    moderate:  'Sedang (olahraga 3–5x/minggu)',
    active:    'Aktif (olahraga 6–7x/minggu)',
    very:      'Sangat aktif (kerja fisik + olahraga)',
  };

  function tdee(profile){
    const b = bmr(profile);
    if(b == null) return null;
    return b * (ACTIVITY_FACTOR[profile.activity] || 1.375);
  }

  /* Target berat default dari tinggi & BMI */
  function defaultTargetWeight(profile){
    const m = profile.height / 100;
    const v = bmi(profile.weight, profile.height);
    if(v == null) return profile.weight;
    if(v >= 25)  return Math.round(23 * m * m * 10)/10;
    if(v >= 23)  return Math.round(22.5 * m * m * 10)/10;
    if(v < 18.5) return Math.round(19 * m * m * 10)/10;
    return Math.round(profile.weight * 10)/10;
  }

  /* ---------- Rencana kalori ---------- */

  function planById(id){
    return (window.DIET_PLANS || []).find(p => p.id === id) || window.DIET_PLANS[0];
  }

  function calorieTarget(profile){
    const t = tdee(profile);
    if(t == null) return null;
    const plan = planById(profile.planId);

    /* Bila target berat di atas berat sekarang -> mode menaikkan berat (surplus) */
    const diffTarget = (profile.targetWeight && profile.weight)
      ? profile.targetWeight - profile.weight : 0;
    const needGain = diffTarget > 0.5;
    const needMaintain = Math.abs(diffTarget) <= 0.5;

    if(plan.fasting52){
      /* 5:2 — hari normal = TDEE, hari puasa = 25% TDEE */
      const fastDay = Math.max(500, Math.min(650, Math.round(t * 0.25)));
      return {
        type:'52',
        normal: Math.round(t),
        fast: fastDay,
        average: Math.round((t*5 + fastDay*2)/7),
        deficitAvg: Math.round(t - (t*5 + fastDay*2)/7),
      };
    }

    if(needGain){
      const target = Math.round((t + 300) / 10) * 10;
      return {
        type:'daily',
        target,
        maintenance: Math.round(t),
        deficit: Math.round(t - target),   /* negatif = surplus */
        surplus: true,
        floored: false,
      };
    }

    if(needMaintain){
      return {
        type:'daily',
        target: Math.round(t / 10) * 10,
        maintenance: Math.round(t),
        deficit: 0,
        maintain: true,
        floored: false,
      };
    }

    const raw = t - plan.deficit;
    const floor = MIN_CAL[profile.sex] || 1200;
    const target = Math.max(floor, Math.round(raw / 10) * 10);
    return {
      type:'daily',
      target,
      maintenance: Math.round(t),
      deficit: Math.round(t - target),
      floored: raw < floor,
      deficitWanted: plan.deficit,
    };
  }

  /* Makro dalam gram */
  function macroTargets(profile, targetKcal){
    const plan = planById(profile.planId);
    let proteinG = Math.round((profile.weight || 0) * plan.proteinPerKg);
    let proteinKcal = proteinG * 4;

    /* Protein tidak boleh mendominasi kalori secara ekstrem */
    const maxProteinKcal = targetKcal * 0.45;
    if(proteinKcal > maxProteinKcal){
      proteinKcal = maxProteinKcal;
      proteinG = Math.round(proteinKcal / 4);
    }

    const fatKcal = targetKcal * (plan.fatPct/100);
    const fatG = Math.round(fatKcal / 9);
    const carbKcal = Math.max(0, targetKcal - proteinKcal - fatKcal);
    const carbG = Math.round(carbKcal / 4);

    const fiberG = Math.round(Math.min(35, Math.max(25, targetKcal / 1000 * 14)));
    /* air minum: pakai mesin waterPlan supaya satu sumber angka */
    const waterMl = waterPlan({ weight: profile.weight }, {}).total;

    return { proteinG, fatG, carbG, fiberG, waterMl };
  }

  /* ---------- Makanan ---------- */

  function foodById(id){
    const base = (window.FOODS || []).find(f => f.id === id);
    if(base) return base;
    /* Makanan custom buatan pengguna (disimpan di Store) */
    if(typeof Store !== 'undefined' && Store.getCustomFood) return Store.getCustomFood(id);
    return null;
  }

  function foodNutrition(food, grams){
    const k = grams / 100;
    return {
      kcal:  Math.round(food.k  * k),
      protein: Math.round(food.p * k * 10)/10,
      carb:  Math.round(food.ch * k * 10)/10,
      fat:   Math.round(food.f * k * 10)/10,
      fiber: Math.round(food.fb * k * 10)/10,
    };
  }

  /* ---------- Olahraga ---------- */

  function burnKcal(met, weightKg, minutes){
    return Math.round(met * weightKg * (minutes/60));
  }

  /* ---------- Air minum ---------- */

  /* Rujukan & angka dasar (semua dalam ml per hari).
     - Kemenkes RI (AKG 2019): total cairan dewasa ±2,3 L (P) / 2,8 L (L).
       Sekitar 70–80% biasanya dari minuman, sisanya dari makanan.
     - EFSA (2010): air minum 2,0 L (P) / 2,5 L (L); total cairan 2,7 / 3,7 L.
     - IOM (2005): total cairan 2,7 / 3,7 L.
     - Formula praktis: 30–35 ml per kg berat badan.
     - ACSM: tambahan ±500–600 ml per jam olahraga.
     - Cuaca panas/lembap: +300–500 ml. */
  const WATER = {
    mlPerKgMin: 30,
    mlPerKgMax: 35,
    mlPerKgDefault: 33,
    glassMl: 250,
    exerciseMlPerHour: 550,
    hotMl: 400,
    akgTotal: { female: 2300, male: 2800 },     /* AKG 2019, dewasa 19–49 */
    efsaDrink: { female: 2000, male: 2500 },    /* EFSA 2010 */
  };

  function waterPlan(profile, opts){
    const o = opts || {};
    const p = profile || {};
    const weight = +p.weight || 60;
    const sex = p.sex === 'male' ? 'male' : 'female';
    const mode = o.mode || p.waterMode || 'bb';

    /* 1) Dari berat badan — 33 ml/kg, dibatasi 30–35 ml/kg */
    const perKg = Math.max(WATER.mlPerKgMin, Math.min(WATER.mlPerKgMax, +p.waterMlPerKg || WATER.mlPerKgDefault));
    const byWeight = Math.round(weight * perKg / 100) * 100;

    /* 2) Dari standar (AKG): total × 75% karena sisanya dari makanan */
    const akgTotal = WATER.akgTotal[sex];
    const akgDrink = Math.round(akgTotal * 0.75 / 100) * 100;

    /* 3) EFSA: angka minum langsung */
    const efsaDrink = WATER.efsaDrink[sex];

    /* Target dasar sesuai mode pilihan */
    let base;
    if(mode === 'akg') base = akgDrink;
    else if(mode === 'efsa') base = efsaDrink;
    else if(mode === 'manual') base = Math.max(800, Math.round((+p.waterManual || 2000) / 50) * 50);
    else base = byWeight;                    /* default: formula berat badan */

    /* Koreksi aktivitas harian (dari level aktivitas profil) */
    const actAdd = { sedentary:0, light:100, moderate:200, active:300, very:400 }[p.activity] || 0;

    /* Koreksi olahraga hari ini (menit latihan tercatat) */
    const exMin = Math.max(0, +o.exerciseMin || 0);
    const exAdd = Math.round(exMin / 60 * WATER.exerciseMlPerHour / 50) * 50;

    /* Cuaca panas / banyak berkeringat */
    const hotAdd = o.hot ? WATER.hotMl : 0;

    const total = Math.max(1200, Math.min(5000, base + actAdd + exAdd + hotAdd));
    const glasses = Math.ceil(total / WATER.glassMl);
    const fullGlasses = Math.floor((+o.drankMl || 0) / WATER.glassMl);

    return {
      mode, weight, perKg,
      base, actAdd, exAdd, hotAdd, total,
      glasses, fullGlasses,
      byWeight, akgTotal, akgDrink, efsaDrink,
      glassMl: WATER.glassMl,
      perKgMin: WATER.mlPerKgMin, perKgMax: WATER.mlPerKgMax,
    };
  }

  /* ---------- Puasa / jendela makan ---------- */

  function hoursBetween(a, b){
    const [ah, am] = a.split(':').map(Number);
    const [bh, bm] = b.split(':').map(Number);
    let start = ah*60 + am;
    let end = bh*60 + bm;
    if(end < start) end += 24*60;          /* lewat tengah malam */
    return (end - start) / 60;
  }

  /* Dari daftar jam makan, deteksi pola puasa.
     Memakai "busur terpendek" melingkar 24 jam: cari celah terbesar antar jam makan,
     jendela makan = 24 jam - celah terbesar. Ini benar untuk pola lewat tengah malam
     (mis. makan 20:00 dan 02:00 -> jendela 6 jam, bukan 18 jam). */
  function detectPattern(mealTimes){
    if(!mealTimes || mealTimes.length < 2) return null;

    const mins = [...new Set(mealTimes.map(t => {
      const [h, m] = String(t).split(':').map(Number);
      return h*60 + m;
    }).filter(n => !isNaN(n)))].sort((a,b) => a-b);

    if(mins.length < 2) return null;

    let gap = 0, gapIdx = 0;
    for(let i=0; i<mins.length; i++){
      const next = (i === mins.length-1) ? mins[0] + 1440 : mins[i+1];
      const g = next - mins[i];
      if(g > gap){ gap = g; gapIdx = i; }
    }

    const startIdx = (gapIdx + 1) % mins.length;
    const firstMin = mins[startIdx];
    const lastMin  = mins[gapIdx];

    const eatingH = (1440 - gap) / 60;
    const fastH = 24 - eatingH;

    return {
      first: fmtTime(Math.floor(firstMin/60), firstMin%60),
      last:  fmtTime(Math.floor(lastMin/60), lastMin%60),
      eatingH: Math.round(eatingH*10)/10,
      fastH: Math.round(fastH*10)/10,
      label: fastH >= 16 ? `IF ${Math.round(fastH)} jam`
           : fastH >= 12 ? 'Puasa ringan'
           : 'Pola makan bebas',
    };
  }

  /* Titik akhir jendela makan hari ini berdasarkan jumlah jam */
  function windowFromHours(startTime, fastHours){
    const [h, m] = startTime.split(':').map(Number);
    const total = h*60 + m;
    const endMin = (total + (24 - fastHours)*60) % (24*60);
    return fmtTime(Math.floor(endMin/60), endMin%60);
  }

  function fmtTime(h, m){
    return String(h).padStart(2,'0') + ':' + String(m || 0).padStart(2,'0');
  }
  function addMinutes(t, mins){
    const [h, m] = t.split(':').map(Number);
    let total = h*60 + m + mins;
    total = ((total % 1440) + 1440) % 1440;
    return fmtTime(Math.floor(total/60), total%60);
  }

  /* ---------- Proyeksi target berat ---------- */

  function projection(profile, avgDeficit){
    const startW = profile.startWeight || profile.weight;
    const targetW = profile.targetWeight;
    if(!startW || !targetW || !profile.weight) return null;

    const remaining = profile.weight - targetW;
    if(Math.abs(remaining) <= 0.5){
      return { reached:true, weeksLeft:0, date:null, ratePerWeek:0, direction:0, remaining:0 };
    }

    /* remaining > 0 = perlu turun; remaining < 0 = perlu naik */
    const direction = remaining > 0 ? -1 : 1;

    let weeklyRate;
    if(direction < 0){
      /* defisit nyata (kkal/hari) -> laju turun */
      const d = (avgDeficit == null) ? 350 : Math.abs(avgDeficit);
      weeklyRate = Math.max(0.15, Math.min(1.0, d * 7 / KCAL_PER_KG_FAT));
    } else {
      /* Surplus aman untuk menaikkan berat: sekitar +300 kkal/hari, maks 0,5 kg/minggu */
      weeklyRate = 300 * 7 / KCAL_PER_KG_FAT;
    }

    const weeksLeft = Math.abs(remaining) / weeklyRate;
    const date = new Date(Date.now() + weeksLeft * 7 * 86400000);

    return {
      reached:false,
      weeksLeft: Math.round(weeksLeft*10)/10,
      date,
      ratePerWeek: Math.round(weeklyRate*100)/100,
      direction,
      remaining: Math.round(Math.abs(remaining)*10)/10,
    };
  }

  /* ---------- Ringkasan harian ---------- */

  function sumIntake(meals){
    const t = { kcal:0, protein:0, carb:0, fat:0, fiber:0 };
    (meals||[]).forEach(m => {
      t.kcal    += m.kcal || 0;
      t.protein += m.protein || 0;
      t.carb    += m.carb || 0;
      t.fat     += m.fat || 0;
      t.fiber   += m.fiber || 0;
    });
    t.protein = Math.round(t.protein*10)/10;
    t.carb    = Math.round(t.carb*10)/10;
    t.fat     = Math.round(t.fat*10)/10;
    t.fiber   = Math.round(t.fiber*10)/10;
    return t;
  }

  /* Kalori tersisa dengan memperhitungkan olahraga */
  function dailyBalance(profile, meals, activities, opts){
    const ct = calorieTarget(profile);
    const intake = sumIntake(meals);
    const burned = (activities||[]).reduce((a,b) => a + (b.kcal||0), 0);
    let base;
    if(ct.type === '52'){
      base = (opts && opts.fastDay) ? ct.fast : ct.normal;
    } else {
      base = ct.target;
    }
    const budget = base + burned;
    return {
      intake, burned, budget,
      remaining: Math.round(budget - intake.kcal),
      pct: budget > 0 ? Math.min(1.4, intake.kcal / budget) : 0,
      target: ct,
    };
  }

  /* ---------- Laporan ---------- */

/* Defisit kumulatif: total kalori yang "dihemat" selama periode tercatat.
     Berguna untuk menjawab "sejauh ini aku sudah hemat berapa kalori?" */
  function cumulative(days, profile){
    const ct = calorieTarget(profile);
    const base = ct.type === '52' ? ct.average : ct.target;
    let totalDeficit = 0, recorded = 0, totalIntake = 0, totalBurn = 0;

    (days || []).forEach(d => {
      if(!d || !d.meals || !d.meals.length) return;
      const intake = sumIntake(d.meals).kcal;
      const burn = (d.activities || []).reduce((a,b) => a + (b.kcal||0), 0);
      totalDeficit += (base + burn) - intake;
      totalIntake += intake;
      totalBurn += burn;
      recorded++;
    });

    return {
      recorded,
      totalDeficit: Math.round(totalDeficit),
      avgDeficit: recorded ? Math.round(totalDeficit / recorded) : 0,
      fatKg: Math.round(totalDeficit / KCAL_PER_KG_FAT * 100) / 100,
      totalIntake: Math.round(totalIntake),
      totalBurn: Math.round(totalBurn),
      kcalPerDay: base,
    };
  }

  function weeklyReport(days, profile){
    const ct = calorieTarget(profile);
    const base = ct.type === '52' ? ct.average : ct.target;
    const valid = days.filter(d => d.meals && d.meals.length > 0);
    if(!valid.length) return null;

    const totalKcal = valid.reduce((a,d) => a + sumIntake(d.meals).kcal, 0);
    const avgKcal = Math.round(totalKcal / valid.length);
    const avgDeficit = base - avgKcal;
    /* perubahan berat: negatif = turun. Defisit positif -> berat turun. */
    const expectedChangeKg = Math.round(-(avgDeficit * valid.length / KCAL_PER_KG_FAT) * 100) / 100;

    const mt = macroTargets(profile, base);
    const proteinHit = valid.filter(d => sumIntake(d.meals).protein >= mt.proteinG * 0.9).length;

    return {
      days: valid.length,
      avgKcal,
      avgDeficit: Math.round(avgDeficit),
      expectedChangeKg,
      proteinHit,
      proteinRate: Math.round(proteinHit / valid.length * 100),
      consistency: Math.round(valid.length / days.length * 100),
    };
  }

  /* Skor kepatuhan sederhana 0–100 */
  function adherenceScore(day, profile){
    const b = dailyBalance(profile, day.meals, day.activities);
    let score = 100;
    const over = b.intake.kcal - b.budget;
    if(over > 0) score -= Math.min(45, over / 20);
    if(b.intake.kcal < b.budget * 0.6) score -= 20;
    const mt = macroTargets(profile, b.budget);
    if(b.intake.protein < mt.proteinG * 0.7) score -= 15;
    if(b.intake.fiber < mt.fiberG * 0.6) score -= 10;
    return Math.max(0, Math.round(score));
  }

  return {
    KCAL_PER_KG_FAT,
    bmi, bmiClass, bmr, tdee, defaultTargetWeight,
    ACTIVITY_FACTOR, ACTIVITY_LABEL,
    planById, calorieTarget, macroTargets,
    foodById, foodNutrition, burnKcal, waterPlan, WATER,
    hoursBetween, detectPattern, windowFromHours, fmtTime, addMinutes,
    projection, sumIntake, dailyBalance, weeklyReport, cumulative, adherenceScore,
  };
})();