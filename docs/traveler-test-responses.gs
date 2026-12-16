/**
 * [테스트 전용] "제주 여행자 불편 사항 설문지" 더미 응답 50건 제출
 * - 가상의 여행자 50명(여행 유형별 페르소나 + 무작위 변화) 응답을 폼에 제출합니다.
 * - 실제 설문 결과가 아닙니다. 자유 의견(Q10)에는 항상 "[더미]"가 붙습니다.
 * - 테스트가 끝나면 폼의 [응답] 탭 > ⋮ > "모든 응답 삭제"로 지우세요.
 * - 사용법: 폼 편집 화면 ⋮ > Apps Script 에 붙여 넣고
 *     1) checkOnly 실행 → 실행 로그에서 "불일치=0" 확인 (제출하지 않음)
 *     2) submitDummyResponses 실행 → 50건 제출
 */
var COUNT = 50;
var SEED = 20261216;
var PLACEHOLDER = /^옵션\s*\d+$/; // "옵션 6"처럼 내용이 비어 있는 선택지는 고르지 않음

// 선택지 문구 (폼과 글자까지 같아야 합니다)
var A = {
  age: ['10대', '20대', '30대', '40대', '50대', '60대 이상'],
  q4: {
    bus: '버스 배차 간격이 길고 시간표를 알기 어려움', taxi: '택시 호출이 어렵거나 오래 걸림',
    park: '주차 공간 부족 및 주차장 정보 부족', far: '관광지 간 거리가 멀어 동선 짜기 어려움',
    nav: '길 안내(지도 앱)가 부정확함', none: '불편한 점 없음'
  },
  q5: {
    many: '정보가 너무 많아 믿을 만한 곳을 고르기 어려움', ad: '광고성 후기가 많음',
    old: '정보가 최신이 아님(휴무, 폐업, 가격 변경)', apps: '여러 앱을 오가며 찾아야 해서 번거로움',
    lang: '외국어 정보가 부족함', none: '불편한 점 없음'
  },
  q6: {
    wait: '대기 시간이 길고 예상하기 어려움', resv: '예약 방법이 제각각임',
    hours: '영업시간·휴무일 정보가 부정확함', price: '가격 대비 만족도를 알기 어려움',
    local: '관광객 위주 식당과 현지 맛집의 구분이 어려움', none: '불편한 점 없음'
  },
  q7: { often: '자주 바꿨다', once: '한두 번 바꿨다', never: '바꾸지 않았다' },
  q8: {
    indoor: '갈 만한 실내 대체 장소를 찾기 어려움', region: '지역별 날씨 차이를 알기 어려움',
    booked: '이미 예약한 일정을 바꾸기 어려움', wind: '바람·파도 등으로 이동이나 활동이 제한됨', none: '해당 없음'
  },
  q9: {
    traffic: '실시간 교통·주차 정보', weather: '날씨에 맞춘 일정 추천', local: '현지인이 추천하는 검증된 장소',
    wait: '식당 대기·예약 현황', route: '동선 자동 짜기'
  }
};

// 여행 유형(페르소나). 숫자는 고를 확률의 가중치입니다.
var PERSONAS = [
  { name: '렌터카 커플', w: 10, age: { '20대': 5, '30대': 4, '40대': 1 }, with: { '연인': 1 },
    move: { '렌터카': 9, '택시': 1 },
    q4: { park: 5, far: 3, nav: 2, none: 0.5 }, q5: { ad: 4, many: 3, old: 2, apps: 2 },
    q6: { wait: 5, local: 3, price: 2, resv: 1 }, q9: { wait: 4, local: 4, traffic: 2, weather: 2 },
    q10: ['유명 카페마다 웨이팅이 1시간이라 대기 현황을 미리 알았으면 좋았을 것 같아요.',
          '후기가 다 광고 같아서 진짜 맛집 고르기가 힘들었어요.',
          '해안도로 주차장이 꽉 차서 몇 바퀴를 돌았어요. 빈 주차장 정보가 있으면 좋겠어요.', ''] },
  { name: '아이 동반 가족', w: 10, age: { '30대': 5, '40대': 5 }, with: { '가족(아이 동반)': 1 },
    move: { '렌터카': 1 },
    q4: { park: 4, far: 4, nav: 1 }, q5: { many: 3, old: 3, apps: 3 },
    q6: { wait: 4, resv: 3, hours: 3 }, q9: { weather: 4, route: 4, traffic: 2, wait: 2 },
    q10: ['비 오는 날 아이랑 갈 실내 장소를 찾느라 한참 헤맸어요.',
          '아이가 지치기 전에 다음 장소까지 얼마나 걸리는지 알고 싶었어요.',
          '아이 의자 있는 식당인지 미리 알 수 있으면 좋겠어요.', ''] },
  { name: '뚜벅이 혼자 여행', w: 9, age: { '20대': 6, '10대': 1, '30대': 2 }, with: { '혼자': 1 },
    move: { '버스': 7, '자전거·도보': 3 },
    q4: { bus: 6, far: 4, taxi: 2, nav: 2 }, q5: { many: 3, apps: 3, old: 2, ad: 2 },
    q6: { wait: 2, price: 3, hours: 3, local: 2 }, q9: { traffic: 5, route: 4, weather: 2, local: 1 },
    q10: ['버스가 40분 넘게 안 와서 일정이 다 밀렸어요. 실제 도착 시간을 알려 주면 좋겠어요.',
          '버스로 갈 수 있는 곳끼리 묶은 코스를 추천받고 싶어요.',
          '혼자 가기 좋은 식당 정보가 부족했어요.', ''] },
  { name: '친구들과 여행', w: 8, age: { '20대': 6, '30대': 3, '10대': 1 }, with: { '친구': 1 },
    move: { '렌터카': 6, '버스': 2, '택시': 2 },
    q4: { park: 3, taxi: 3, far: 3, nav: 1 }, q5: { ad: 4, many: 3, apps: 2 },
    q6: { wait: 4, local: 4, price: 2, resv: 2 }, q9: { local: 5, wait: 3, route: 3 },
    q10: ['밤늦게 숙소로 돌아갈 때 택시가 안 잡혀서 고생했어요.',
          '인원이 많아 예약 가능한 식당을 찾기 어려웠어요.', ''] },
  { name: '부모님 모시고 가족', w: 6, age: { '40대': 3, '50대': 5, '60대 이상': 2 }, with: { '가족(성인만)': 1 },
    move: { '렌터카': 7, '택시': 3 },
    q4: { far: 4, park: 3, nav: 2 }, q5: { many: 3, old: 3, apps: 2 },
    q6: { hours: 4, wait: 3, resv: 3 }, q9: { route: 5, weather: 3, traffic: 2 },
    q10: ['부모님이 많이 걷기 힘드셔서 가까운 주차장 정보가 꼭 필요했어요.',
          '휴무일 정보가 틀려서 헛걸음을 했어요.', ''] },
  { name: '중장년 투어 여행', w: 5, age: { '50대': 5, '60대 이상': 5 }, with: { '친구': 2, '가족(성인만)': 2, '기타': 1 },
    move: { '투어 상품(버스·택시 투어)': 7, '택시': 3 },
    q4: { far: 3, taxi: 2, none: 3, bus: 1 }, q5: { many: 3, apps: 4, old: 2, none: 1 },
    q6: { price: 3, local: 3, hours: 2, none: 1 }, q9: { local: 4, weather: 3, route: 3 },
    q10: ['앱이 너무 많아서 어떤 걸 써야 할지 모르겠어요. 하나로 다 되면 좋겠어요.',
          '글씨가 크고 쉬운 앱이었으면 좋겠습니다.', ''] },
  { name: '외국인·교포 여행자', w: 2, age: { '20대': 2, '30대': 2, '40대': 1 }, with: { '친구': 1, '혼자': 1, '연인': 1 },
    move: { '버스': 4, '택시': 3, '투어 상품(버스·택시 투어)': 2 },
    q4: { bus: 3, taxi: 3, nav: 3 }, q5: { lang: 8, apps: 2 },
    q6: { resv: 4, wait: 2, price: 2 }, q9: { traffic: 3, local: 3, wait: 3 },
    q10: ['영어로 된 버스 안내와 식당 메뉴가 부족했어요.', '외국 전화번호로는 식당 예약이 어려웠어요.'] }
];

/* ---------- 난수 도우미 (같은 SEED면 같은 50명을 다시 만듦) ---------- */
function makeRng_(seed) {
  var s = seed;
  return function () { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; };
}
function weighted_(rng, table) { // { 값: 가중치 }
  var keys = Object.keys(table), sum = 0;
  keys.forEach(function (k) { sum += table[k]; });
  var r = rng() * sum;
  for (var i = 0; i < keys.length; i++) { r -= table[keys[i]]; if (r <= 0) return keys[i]; }
  return keys[keys.length - 1];
}
function pickFrom_(rng, map, table) { return map[weighted_(rng, table)]; }
function pickTwo_(rng, map, table, max) { // 체크박스: 1~2개, "없음"은 혼자만
  var first = weighted_(rng, table);
  if (first === 'none' || max < 2 || rng() < 0.28) return [map[first]];
  var rest = {}; Object.keys(table).forEach(function (k) { if (k !== first && k !== 'none') rest[k] = table[k]; });
  if (!Object.keys(rest).length) return [map[first]];
  return [map[first], map[weighted_(rng, rest)]];
}

/* ---------- 50명 응답 계획 ---------- */
function buildPlan_() {
  var rng = makeRng_(SEED);
  var total = 0; PERSONAS.forEach(function (p) { total += p.w; });
  var people = [];
  PERSONAS.forEach(function (p) { for (var i = 0; i < Math.round(COUNT * p.w / total); i++) people.push(p); });
  while (people.length < COUNT) people.push(PERSONAS[0]);
  people = people.slice(0, COUNT);
  // 순서 섞기 (응답 시간이 유형별로 몰리지 않게)
  for (var i = people.length - 1; i > 0; i--) { var j = Math.floor(rng() * (i + 1)); var t = people[i]; people[i] = people[j]; people[j] = t; }

  return people.map(function (p) {
    var q7 = weighted_(rng, { often: 3, once: 5, never: 2 });
    var q8 = q7 === 'never'
      ? (rng() < 0.8 ? A.q8.none : A.q8.region)
      : pickFrom_(rng, A.q8, p.move['버스'] || p.move['자전거·도보'] ? { wind: 3, indoor: 3, region: 3, booked: 1 } : { indoor: 4, region: 3, booked: 3, wind: 2 });
    var note = p.q10[Math.floor(rng() * p.q10.length)];
    return {
      persona: p.name,
      a: [
        weighted_(rng, p.age),
        weighted_(rng, p.with),
        weighted_(rng, p.move),
        pickTwo_(rng, A.q4, p.q4, 2),
        pickFrom_(rng, A.q5, p.q5),
        pickFrom_(rng, A.q6, p.q6),
        A.q7[q7],
        q8,
        pickTwo_(rng, A.q9, p.q9, 2),
        note ? '[더미] ' + note : ''
      ]
    };
  });
}

/* ---------- 폼 문항 읽기 ---------- */
function formItems_() {
  var form = FormApp.getActiveForm();
  var items = form.getItems().filter(function (it) {
    var t = it.getType();
    return t === FormApp.ItemType.MULTIPLE_CHOICE || t === FormApp.ItemType.CHECKBOX || t === FormApp.ItemType.PARAGRAPH_TEXT;
  });
  if (items.length !== 10) throw new Error('질문이 10개가 아닙니다 (' + items.length + '개). 제주 여행자 설문 폼인지 확인하세요.');
  items.forEach(function (it, i) {
    if (it.getTitle().indexOf('Q' + (i + 1) + '.') !== 0) throw new Error((i + 1) + '번째 질문 제목이 "Q' + (i + 1) + '."로 시작하지 않습니다: ' + it.getTitle());
  });
  return { form: form, items: items };
}
function choices_(it) {
  var t = it.getType();
  var list = t === FormApp.ItemType.MULTIPLE_CHOICE ? it.asMultipleChoiceItem().getChoices()
    : t === FormApp.ItemType.CHECKBOX ? it.asCheckboxItem().getChoices() : [];
  return list.map(function (c) { return c.getValue(); }).filter(function (v) { return !PLACEHOLDER.test(v); });
}

// 1) 먼저 실행: 제출하지 않고 문항·선택지가 맞는지만 확인
function checkOnly() {
  var f = formItems_();
  var plan = buildPlan_();
  var bad = [], count = {};
  plan.forEach(function (r, idx) {
    count[r.persona] = (count[r.persona] || 0) + 1;
    r.a.forEach(function (ans, qi) {
      var list = choices_(f.items[qi]);
      if (!list.length) return;
      [].concat(ans).forEach(function (v) { if (list.indexOf(v) < 0) bad.push('응답' + (idx + 1) + ' Q' + (qi + 1) + ': ' + v); });
    });
  });
  Logger.log('문항 10개 확인, 계획 ' + plan.length + '건, 불일치=' + bad.length + (bad.length ? '\n' + bad.slice(0, 10).join('\n') : ''));
  Logger.log('유형별 인원: ' + JSON.stringify(count));
  Logger.log('예시 1번 응답: ' + JSON.stringify(plan[0].a));
}

// 3) 리포트용: 폼에 들어온 응답을 JSON으로 실행 로그에 출력 (10건씩 나눠 출력)
function exportResponses() {
  var form = FormApp.getActiveForm();
  var rows = form.getResponses().map(function (r) {
    var a = {};
    r.getItemResponses().forEach(function (ir) {
      var m = ir.getItem().getTitle().match(/^Q(\d+)\./);
      if (m) a['q' + m[1]] = ir.getResponse();
    });
    a.t = Utilities.formatDate(r.getTimestamp(), 'Asia/Seoul', 'yyyy-MM-dd HH:mm:ss');
    return a;
  });
  Logger.log('TOTAL ' + rows.length);
  for (var i = 0; i < rows.length; i += 10) Logger.log('ROWS ' + i + ' ' + JSON.stringify(rows.slice(i, i + 10)));
}

// 2) 확인 뒤 실행: 50건 제출
function submitDummyResponses() {
  var f = formItems_();
  var plan = buildPlan_();
  plan.forEach(function (r) {
    r.a.forEach(function (ans, qi) {
      var list = choices_(f.items[qi]);
      [].concat(ans).forEach(function (v) { if (list.length && list.indexOf(v) < 0) throw new Error('선택지가 폼과 다릅니다 (Q' + (qi + 1) + '): ' + v + ' — checkOnly 로 먼저 확인하세요.'); });
    });
  });
  plan.forEach(function (r) {
    var resp = f.form.createResponse();
    r.a.forEach(function (ans, qi) {
      var it = f.items[qi], t = it.getType();
      if (t === FormApp.ItemType.MULTIPLE_CHOICE) resp.withItemResponse(it.asMultipleChoiceItem().createResponse(ans));
      else if (t === FormApp.ItemType.CHECKBOX) resp.withItemResponse(it.asCheckboxItem().createResponse(ans));
      else if (t === FormApp.ItemType.PARAGRAPH_TEXT && ans) resp.withItemResponse(it.asParagraphTextItem().createResponse(ans));
    });
    resp.submit();
    Utilities.sleep(200);
  });
  Logger.log('더미 응답 ' + plan.length + '건 제출 완료. 테스트가 끝나면 [응답] 탭에서 모두 삭제하세요.');
}
