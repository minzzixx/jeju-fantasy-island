/**
 * 설문 엑셀(.xlsx) 읽기 — 외부 라이브러리 없이 구현
 * .xlsx 는 XML 파일들을 zip 으로 묶은 것이라, zip 을 직접 풀고(DecompressionStream) XML 을 읽습니다.
 *
 * 양식 버전: tools/survey-data.json 의 templateVersion 과 맞춰야 합니다.
 * 주 버전(앞자리)이 다르면 열을 읽는 방식이 달라진 것이므로 경고를 보여 줍니다.
 */
const SUPPORTED_TEMPLATE_MAJOR = 1;

const REL_NS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const TYPE_MAP = {
  '객관식': 'radio', '객관식질문': 'radio', '라디오': 'radio',
  '체크박스': 'checkbox', '복수선택': 'checkbox',
  '장문형': 'paragraph', '주관식': 'paragraph', '서술형': 'paragraph',
  '단답형': 'short'
};

/* ---------- zip ---------- */
async function inflateRaw(bytes) {
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

async function openZip(buf) {
  const u8 = new Uint8Array(buf);
  const dv = new DataView(buf);
  let eocd = -1;
  for (let i = u8.length - 22; i >= Math.max(0, u8.length - 65557); i--) {
    if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error('엑셀(.xlsx) 파일이 아니거나 손상된 파일입니다.');

  const count = dv.getUint16(eocd + 10, true);
  let p = dv.getUint32(eocd + 16, true);
  const dec = new TextDecoder('utf-8');
  const files = {};
  for (let i = 0; i < count; i++) {
    if (dv.getUint32(p, true) !== 0x02014b50) throw new Error('엑셀 파일 구조를 읽지 못했습니다.');
    const method = dv.getUint16(p + 10, true);
    const csize = dv.getUint32(p + 20, true);
    const nlen = dv.getUint16(p + 28, true);
    const elen = dv.getUint16(p + 30, true);
    const clen = dv.getUint16(p + 32, true);
    const lho = dv.getUint32(p + 42, true);
    const name = dec.decode(u8.subarray(p + 46, p + 46 + nlen));
    files[name] = { method, csize, lho };
    p += 46 + nlen + elen + clen;
  }

  return {
    async text(name) {
      const f = files[name];
      if (!f) return null;
      const nlen = dv.getUint16(f.lho + 26, true);
      const elen = dv.getUint16(f.lho + 28, true);
      const start = f.lho + 30 + nlen + elen;
      const raw = u8.subarray(start, start + f.csize);
      if (f.method === 0) return dec.decode(raw);
      if (f.method === 8) return dec.decode(await inflateRaw(raw));
      throw new Error('지원하지 않는 압축 방식입니다.');
    }
  };
}

/* ---------- xml ---------- */
const parseXml = (s) => new DOMParser().parseFromString(s, 'application/xml');
const els = (node, name) => [...node.getElementsByTagNameNS('*', name)];

function colIndex(ref) {
  let n = 0;
  for (const ch of ref.match(/^[A-Z]+/)[0]) n = n * 26 + ch.charCodeAt(0) - 64;
  return n - 1;
}

function sharedStrings(xml) {
  if (!xml) return [];
  return els(parseXml(xml), 'si').map((si) =>
    els(si, 't').filter((t) => t.parentElement.localName !== 'rPh').map((t) => t.textContent).join(''));
}

function sheetRows(xml, shared) {
  const rows = [];
  for (const row of els(parseXml(xml), 'row')) {
    const arr = [];
    for (const c of els(row, 'c')) {
      const t = c.getAttribute('t');
      let val = '';
      if (t === 'inlineStr') {
        val = els(c, 't').map((x) => x.textContent).join('');
      } else {
        const v = els(c, 'v')[0];
        val = v ? v.textContent : '';
        if (t === 's') val = shared[parseInt(val, 10)] ?? '';
      }
      arr[colIndex(c.getAttribute('r'))] = String(val).trim();
    }
    rows[parseInt(row.getAttribute('r'), 10) - 1] = arr;
  }
  return rows;
}

async function readWorkbook(zip) {
  const wb = parseXml(await zip.text('xl/workbook.xml'));
  const relXml = parseXml(await zip.text('xl/_rels/workbook.xml.rels'));
  const targets = {};
  els(relXml, 'Relationship').forEach((r) => { targets[r.getAttribute('Id')] = r.getAttribute('Target'); });
  const shared = sharedStrings(await zip.text('xl/sharedStrings.xml'));

  const sheets = [];
  for (const s of els(wb, 'sheet')) {
    let target = targets[s.getAttributeNS(REL_NS, 'id')] || '';
    target = target.startsWith('/') ? target.slice(1) : 'xl/' + target;
    const xml = await zip.text(target);
    if (xml) sheets.push({ name: s.getAttribute('name'), rows: sheetRows(xml, shared) });
  }
  return sheets;
}

/* ---------- 설문 양식 해석 ---------- */
const norm = (s) => String(s || '').replace(/\s+/g, '');

/**
 * @returns {{survey: object, warnings: string[], errors: string[]}}
 */
async function parseSurveyXlsx(buf) {
  const zip = await openZip(buf);
  const sheets = await readWorkbook(zip);
  if (!sheets.length) throw new Error('시트를 찾지 못했습니다.');

  const qSheet = sheets.find((s) => norm(s.name) === '설문') || sheets[0];
  const infoSheet = sheets.find((s) => norm(s.name) === '폼정보');
  const warnings = [];
  const errors = [];

  // --- 폼 정보
  const info = { title: '', description: '', version: '' };
  if (infoSheet) {
    for (const row of infoSheet.rows) {
      if (!row) continue;
      const label = norm(row[0]);
      if (label === '폼제목') info.title = row[1] || '';
      else if (label === '폼설명') info.description = row[1] || '';
      else if (label === '양식버전') info.version = row[1] || '';
    }
  } else {
    warnings.push("'폼 정보' 시트가 없어 폼 제목·설명은 입력하지 않습니다.");
  }
  if (!info.version) warnings.push('양식 버전을 확인할 수 없습니다. 내려받은 양식을 사용했는지 확인하세요.');
  else if (parseInt(info.version, 10) !== SUPPORTED_TEMPLATE_MAJOR) {
    warnings.push(`양식 버전(${info.version})이 이 확장프로그램이 지원하는 버전(${SUPPORTED_TEMPLATE_MAJOR}.x)과 다릅니다. 새 양식을 다시 내려받아 사용하세요.`);
  }

  // --- 머리글 위치 찾기
  const headerRow = qSheet.rows.find((r) => r && r.some((c) => norm(c) === '질문'));
  if (!headerRow) throw new Error("'설문' 시트에서 머리글(번호·유형·질문…)을 찾지 못했습니다. 양식의 첫 줄을 바꾸지 마세요.");
  const headerIdx = qSheet.rows.indexOf(headerRow);
  const col = { no: -1, type: -1, q: -1, req: -1, max: -1, opts: [] };
  headerRow.forEach((h, i) => {
    const n = norm(h);
    if (n === '번호') col.no = i;
    else if (n === '유형') col.type = i;
    else if (n === '질문') col.q = i;
    else if (n.startsWith('필수')) col.req = i;
    else if (n.startsWith('최대선택')) col.max = i;
    else if (n.startsWith('선택지')) col.opts.push(i);
  });
  if (col.type < 0 || col.q < 0) throw new Error("'유형', '질문' 열을 찾지 못했습니다.");

  // --- 문항
  const questions = [];
  for (let r = headerIdx + 1; r < qSheet.rows.length; r++) {
    const row = qSheet.rows[r];
    if (!row || row.every((c) => !c)) continue;
    const line = r + 1;
    const question = row[col.q] || '';
    const typeText = row[col.type] || '';
    if (!question) { errors.push(`${line}행: 질문이 비어 있습니다.`); continue; }
    const type = TYPE_MAP[norm(typeText)];
    if (!type) { errors.push(`${line}행: 유형 '${typeText}' 을(를) 알 수 없습니다. (객관식/체크박스/장문형/단답형)`); continue; }

    const options = col.opts.map((i) => row[i] || '').filter(Boolean);
    const choice = type === 'radio' || type === 'checkbox';
    if (choice && options.length < 1) { errors.push(`${line}행: ${typeText} 문항에는 선택지가 필요합니다.`); continue; }
    if (choice && options.length === 1) warnings.push(`${line}행: 선택지가 1개뿐입니다.`);
    if (!choice && options.length) warnings.push(`${line}행: ${typeText} 문항의 선택지는 무시합니다.`);

    const no = col.no >= 0 ? row[col.no] || '' : '';
    let title = no ? `${no.replace(/[.\s]+$/, '')}. ${question}` : question;
    const max = col.max >= 0 ? parseInt(row[col.max], 10) : NaN;
    if (type === 'checkbox' && max > 0 && !/최대/.test(title)) title += ` (최대 ${max}개)`;

    const reqText = col.req >= 0 ? (row[col.req] || '').toUpperCase() : '';
    questions.push({
      title,
      type,
      options: choice ? options : [],
      required: reqText === 'O' || reqText === 'Y' || reqText === '예',
      max: type === 'checkbox' && max > 0 ? max : null
    });
  }
  if (!questions.length && !errors.length) errors.push('문항이 한 개도 없습니다. 예시 줄을 지우고 질문을 적었는지 확인하세요.');

  return {
    survey: { title: info.title, description: info.description, templateVersion: info.version, questions },
    warnings,
    errors
  };
}
