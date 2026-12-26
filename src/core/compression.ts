import type { CompressionMeta, Language } from '../types.js';

/**
 * 2-stage natural-language compression engine tailored for Portuguese (PT-BR)
 * and English (EN) critical reviews.
 *
 * Stage 1: Language-specific static dictionary encoding using unused ASCII
 *          control bytes:
 *          - 1-byte tokens (24 ultra-frequent sequences: 0x01..0x08, 0x0E..0x1D)
 *          - 2-byte tokens (0x0B + index 0..255 for 256 frequent words/phrases/morphemes)
 *          - Literal escape (0x0C + raw byte) if input ever contains control bytes
 * Stage 2: Native CompressionStream('deflate-raw') (with graceful fallback)
 * Selection: Picks strictly the smallest output among:
 *   0 = raw UTF-8
 *   1 = language dictionary only
 *   2 = deflate-raw only
 *   3 = language dictionary + deflate-raw
 * Header byte: bits 0..3 = algorithm (0..3), bit 4 = language (0=pt, 1=en)
 */

const ONE_BYTE_CODES: number[] = [
  0x01, 0x02, 0x03, 0x04, 0x05, 0x06, 0x07, 0x08,
  0x0e, 0x0f, 0x10, 0x11, 0x12, 0x13, 0x14, 0x15,
  0x16, 0x17, 0x18, 0x19, 0x1a, 0x1b, 0x1c, 0x1d,
];
const TWO_BYTE_PREFIX = 0x0b;
const ESCAPE_BYTE = 0x0c;

const RESERVED_CONTROL = new Set<number>([
  ...ONE_BYTE_CODES,
  TWO_BYTE_PREFIX,
  ESCAPE_BYTE,
]);

// Top 24 single-byte tokens + up to 256 two-byte tokens for Portuguese
const PT_TOKENS: string[] = [
  // Top 24 -> 1 byte each
  ' que ', ' não ', ' para ', ' com ', ' uma ', ' por ', ' mais ', ' como ',
  ' mas ', ' muito ', ' dos ', ' das ', ' seu ', ' sua ', 'ção', 'mente',
  ' personagem', ' episódio', ' história', ' filme', ' série', ' temporada', 'ando ', 'endo ',
  // Next up to 256 -> 2 bytes each
  ' personagens', ' episódios', ' capítulos', ' capítulo', ' temporadas', ' filmes', ' séries',
  ' anime', ' animes', ' mangá', ' livro', ' jogo', ' obra', ' obras', ' review', ' resenha',
  ' crítica', ' roteiro', ' direção', ' diretor', ' fotografia', ' cinematografia', ' trilha',
  ' sonora', ' atuação', ' atuações', ' elenco', ' protagonista', ' antagonista', ' vilão',
  ' narrativa', ' desenvolvimento', ' construção', ' ritmo', ' clímax', ' desfecho', ' final',
  ' começo', ' início', ' metade', ' cena', ' cenas', ' momento', ' momentos', ' diálogo',
  ' diálogos', ' visual', ' visuais', ' animação', ' arte', ' estilo', ' atmosfera', ' clima',
  ' tensão', ' emoção', ' emocional', ' impacto', ' profundidade', ' tema', ' temas', ' mensagem',
  ' original', ' originalidade', ' criatividade', ' qualidade', ' produção', ' adaptação',
  ' fidelidade', ' universo', ' mundo', ' ambientação', ' cenário', ' cenários', ' detalhes',
  ' detalhe', ' spoiler', ' spoilers', ' reviravolta', ' surpresa', ' expectativa', ' expectativas',
  ' excelente', ' incrível', ' fantástico', ' maravilhoso', ' ótimo', ' ótima', ' perfeito',
  ' perfeita', ' bom ', ' boa ', ' melhor', ' melhores', ' pior', ' piores', ' fraco', ' fraca',
  ' ruim', ' mediano', ' mediana', ' interessante', ' envolvente', ' emocionante', ' marcante',
  ' memorável', ' divertido', ' divertida', ' pesado', ' pesada', ' sombrio', ' sombria',
  ' bonito', ' bonita', ' lindo', ' linda', ' complexo', ' complexa', ' simples', ' direto',
  ' cansativo', ' lento', ' lenta', ' rápido', ' rápida', ' corrido', ' previsível', ' confuso',
  ' apesar ', ' embora ', ' porém ', ' todavia ', ' entretanto ', ' porque ', ' pois ', ' quando ',
  ' enquanto ', ' onde ', ' ainda ', ' também ', ' apenas ', ' somente ', ' quase ', ' sempre ',
  ' nunca ', ' talvez ', ' realmente ', ' exatamente ', ' praticamente ', ' totalmente ',
  ' completamente ', ' simplesmente ', ' infelizmente ', ' felizmente ', ' principalmente ',
  ' especialmente ', ' inicialmente ', ' finalmente ', ' além ', ' disso', ' desse', ' dessa',
  ' neste', ' nesta', ' nesse', ' nessa', ' pelo ', ' pela ', ' pelos ', ' pelas ', ' entre ',
  ' sobre ', ' depois ', ' antes ', ' durante ', ' contra ', ' desde ', ' até ', ' sem ', ' sob ',
  ' isso ', ' tudo ', ' nada ', ' algo ', ' alguém ', ' ninguém ', ' cada ', ' outro', ' outra',
  ' outros', ' outras', ' mesmo', ' mesma', ' mesmos', ' próprio', ' própria', ' todo ', ' toda ',
  ' todos ', ' todas ', ' alguns ', ' algumas ', ' muitos ', ' muitas ', ' pouco', ' pouca',
  ' grande', ' grandes', ' pequeno', ' pequena', ' novo', ' nova', ' primeiro', ' primeira',
  ' segundo', ' segunda', ' último', ' última', ' ponto', ' pontos', ' parte', ' partes',
  ' forma', ' maneira', ' jeito', ' tempo', ' vezes', ' vez ', ' vida ', ' relação', ' sentido',
  ' ideia', ' problema', ' problemas', ' defeito', ' defeitos', ' destaque', ' destaques',
  ' positivo', ' negativo', ' vale ', ' pena', ' recomendo', ' assistir', ' assisti', ' ler ',
  ' li ', ' jogar', ' joguei', ' gostei', ' adorei', ' achei', ' acho ', ' sinto ', ' parece',
  ' consegue', ' conseguir', ' funciona', ' faz ', ' fazer ', ' feito', ' sendo ', ' está ',
  ' estão ', ' estava', ' foi ', ' foram ', ' era ', ' eram ', ' ser ', ' ter ', ' tem ', ' têm ',
  ' tinha', ' pode ', ' podem ', ' poderia', ' deve ', ' deveria', 'ções', 'ível', 'ável',
  'dade', 'mento', 'ência', 'ância', 'ismo', 'ista', 'inho', 'inha', 'ando', 'endo', 'indo',
  'ário', 'ária', 'ório', 'ória', 'oso ', 'osa ', 'ente ', '\n\n', ' > ', ' **', '** ', '>!', '!<',
];

// Top 24 single-byte tokens + up to 256 two-byte tokens for English
const EN_TOKENS: string[] = [
  // Top 24 -> 1 byte each
  ' the ', ' and ', ' that ', ' with ', ' this ', ' for ', ' from ', ' have ',
  ' was ', ' are ', ' but ', ' not ', ' you ', ' they ', 'tion', 'ing ',
  ' character', ' episode', ' story', ' movie', ' series', ' season', 'ment', 'ness',
  // Next up to 256 -> 2 bytes each
  ' characters', ' episodes', ' chapters', ' chapter', ' seasons', ' movies', ' film', ' films',
  ' anime', ' manga', ' book', ' books', ' game', ' games', ' album', ' review', ' critique',
  ' writing', ' script', ' direction', ' director', ' cinematography', ' soundtrack', ' music',
  ' acting', ' performance', ' performances', ' cast', ' protagonist', ' antagonist', ' villain',
  ' narrative', ' development', ' pacing', ' climax', ' ending', ' beginning', ' opening',
  ' scene', ' scenes', ' moment', ' moments', ' dialogue', ' visual', ' visuals', ' animation',
  ' art ', ' style', ' atmosphere', ' tension', ' emotion', ' emotional', ' impact', ' depth',
  ' theme', ' themes', ' message', ' original', ' creativity', ' quality', ' production',
  ' adaptation', ' worldbuilding', ' world', ' setting', ' detail', ' details', ' spoiler',
  ' spoilers', ' twist', ' surprise', ' expectations', ' masterpiece', ' excellent', ' amazing',
  ' brilliant', ' fantastic', ' wonderful', ' great', ' perfect', ' good ', ' better', ' best',
  ' worse', ' worst', ' weak', ' poor', ' average', ' interesting', ' engaging', ' compelling',
  ' memorable', ' entertaining', ' heavy', ' dark', ' beautiful', ' complex', ' simple', ' slow',
  ' fast', ' rushed', ' predictable', ' confusing', ' boring', ' disappointing', ' satisfying',
  ' however', ' although', ' though', ' because', ' while ', ' where ', ' when ', ' still ',
  ' also ', ' only ', ' just ', ' almost ', ' always ', ' never ', ' maybe ', ' really ',
  ' actually', ' basically', ' totally', ' completely', ' simply', ' unfortunately', ' especially',
  ' particularly', ' finally', ' initially', ' overall', ' between ', ' about ', ' after ',
  ' before ', ' during ', ' through ', ' against ', ' without ', ' within ', ' under ', ' into ',
  ' over ', ' something', ' nothing', ' everything', ' someone', ' everyone', ' another', ' other',
  ' others', ' same ', ' every ', ' some ', ' many ', ' much ', ' more ', ' most ', ' very ',
  ' little', ' few ', ' first', ' second', ' third', ' last', ' next', ' point', ' points',
  ' part', ' parts', ' way ', ' time', ' times', ' life ', ' sense', ' feeling', ' idea',
  ' problem', ' problems', ' flaw', ' flaws', ' highlight', ' highlights', ' positive', ' negative',
  ' worth ', ' recommend', ' watching', ' watched', ' reading', ' read ', ' playing', ' played',
  ' loved', ' liked', ' think', ' feels', ' felt ', ' seems', ' works', ' makes', ' making',
  ' made ', ' being ', ' been ', ' were ', ' will ', ' would ', ' could ', ' should ', ' might ',
  ' must ', ' does ', ' didn\'t', ' doesn\'t', ' don\'t', ' isn\'t', ' wasn\'t', ' can\'t',
  ' won\'t', ' it\'s', ' that\'s', ' there\'s', ' what\'s', ' there ', ' their ', ' them ',
  ' these ', ' those ', ' which ', ' whose ', ' whom ', ' here ', ' then ', ' than ', ' such ',
  ' well ', ' even ', ' back ', ' down ', ' look', ' looking', ' looks', ' love', ' like ',
  ' know', ' want', ' need', ' give', ' take', ' find', ' come', ' goes', ' going', ' around',
  'tions', 'able', 'ible', 'ical', 'ious', 'eous', 'ally', 'less', 'ful ', 'ize ', 'ised',
  'ized', 'ing,', 'ing.', 'ed ', 'ly ', 'er ', 'est ', '\n\n', ' > ', ' **', '** ', '>!', '!<',
];

const encoder = new TextEncoder();
const decoder = new TextDecoder();

interface CompiledDict {
  tokens: Uint8Array[];
  byFirstByte: Map<number, Array<{ bytes: Uint8Array; index: number }>>;
}

const compiledCache = new Map<Language, CompiledDict>();

function getCompiledDict(lang: Language): CompiledDict {
  const cached = compiledCache.get(lang);
  if (cached) return cached;

  const list = (lang === 'pt' ? PT_TOKENS : EN_TOKENS).slice(0, ONE_BYTE_CODES.length + 256);
  const tokens = list.map((s) => encoder.encode(s));
  const byFirstByte = new Map<number, Array<{ bytes: Uint8Array; index: number }>>();

  tokens.forEach((bytes, index) => {
    if (bytes.length === 0) return;
    const fb = bytes[0];
    let bucket = byFirstByte.get(fb);
    if (!bucket) {
      bucket = [];
      byFirstByte.set(fb, bucket);
    }
    bucket.push({ bytes, index });
  });

  // Sort each bucket longest-first for greedy maximal match
  for (const bucket of byFirstByte.values()) {
    bucket.sort((a, b) => b.bytes.length - a.bytes.length);
  }

  const compiled: CompiledDict = { tokens, byFirstByte };
  compiledCache.set(lang, compiled);
  return compiled;
}

function dictEncodeBytes(input: Uint8Array, lang: Language): Uint8Array {
  const dict = getCompiledDict(lang);
  const out: number[] = [];
  let i = 0;

  while (i < input.length) {
    const b = input[i];
    const bucket = dict.byFirstByte.get(b);
    let matchedIndex = -1;
    let matchedLen = 0;

    if (bucket) {
      for (const entry of bucket) {
        const len = entry.bytes.length;
        if (i + len <= input.length) {
          let ok = true;
          for (let j = 1; j < len; j++) {
            if (input[i + j] !== entry.bytes[j]) {
              ok = false;
              break;
            }
          }
          if (ok) {
            // Only substitute if it actually saves bytes
            const codeCost = entry.index < ONE_BYTE_CODES.length ? 1 : 2;
            if (len > codeCost) {
              matchedIndex = entry.index;
              matchedLen = len;
              break;
            }
          }
        }
      }
    }

    if (matchedIndex !== -1) {
      if (matchedIndex < ONE_BYTE_CODES.length) {
        out.push(ONE_BYTE_CODES[matchedIndex]);
      } else {
        out.push(TWO_BYTE_PREFIX, matchedIndex - ONE_BYTE_CODES.length);
      }
      i += matchedLen;
    } else {
      if (RESERVED_CONTROL.has(b)) {
        out.push(ESCAPE_BYTE, b);
      } else {
        out.push(b);
      }
      i++;
    }
  }

  return new Uint8Array(out);
}

function dictDecodeBytes(input: Uint8Array, lang: Language): Uint8Array {
  const dict = getCompiledDict(lang);
  const oneByteMap = new Map<number, number>();
  ONE_BYTE_CODES.forEach((code, idx) => oneByteMap.set(code, idx));

  const out: number[] = [];
  let i = 0;
  while (i < input.length) {
    const b = input[i];
    if (b === ESCAPE_BYTE && i + 1 < input.length) {
      out.push(input[i + 1]);
      i += 2;
    } else if (b === TWO_BYTE_PREFIX && i + 1 < input.length) {
      const idx = ONE_BYTE_CODES.length + input[i + 1];
      const tok = dict.tokens[idx];
      if (tok) {
        for (let j = 0; j < tok.length; j++) out.push(tok[j]);
      }
      i += 2;
    } else {
      const oneIdx = oneByteMap.get(b);
      if (oneIdx !== undefined && dict.tokens[oneIdx]) {
        const tok = dict.tokens[oneIdx];
        for (let j = 0; j < tok.length; j++) out.push(tok[j]);
      } else {
        out.push(b);
      }
      i++;
    }
  }
  return new Uint8Array(out);
}

async function streamTransform(
  data: Uint8Array,
  stream: CompressionStream | DecompressionStream
): Promise<Uint8Array> {
  const writer = stream.writable.getWriter();
  const writePromise = writer
    .write(data as unknown as BufferSource)
    .then(() => writer.close());
  const reader = stream.readable.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    if (value) {
      chunks.push(value);
      total += value.byteLength;
    }
  }
  await writePromise;
  const result = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    result.set(c, offset);
    offset += c.byteLength;
  }
  return result;
}

async function deflateRaw(data: Uint8Array): Promise<Uint8Array | null> {
  if (typeof CompressionStream === 'undefined') return null;
  try {
    return await streamTransform(data, new CompressionStream('deflate-raw'));
  } catch {
    return null;
  }
}

async function inflateRaw(data: Uint8Array): Promise<Uint8Array> {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('DecompressionStream not supported in this browser.');
  }
  return await streamTransform(data, new DecompressionStream('deflate-raw'));
}

/**
 * Lightweight heuristic language detector (Portuguese vs English) so
 * mixed-language reviews always use their best dictionary.
 */
export function detectTextLanguage(text: string, fallback: Language): Language {
  if (!text || text.trim().length < 18) return fallback;
  const lower = ` ${text.toLowerCase()} `;

  // Portuguese diacritics are a very strong signal
  const ptAccents = (lower.match(/[ãõçêôáéíóúàâ]/g) || []).length;
  const ptHits = (
    lower.match(
      /\b(que|não|para|com|uma|mais|como|mas|muito|filme|série|episódio|capítulo|personagem|história|também|ainda|porque|sobre|melhor|pior|entre|depois|antes)\b/g
    ) || []
  ).length;
  const enHits = (
    lower.match(
      /\b(the|and|that|with|this|from|have|they|which|would|about|because|movie|series|episode|chapter|character|story|however|although|really|better|through|between)\b/g
    ) || []
  ).length;

  const ptScore = ptHits * 2 + ptAccents * 1.5;
  const enScore = enHits * 2;
  if (ptScore === enScore) return fallback;
  return ptScore > enScore ? 'pt' : 'en';
}

export interface CompressedResult {
  bytes: Uint8Array;
  meta: CompressionMeta;
}

export async function compressText(
  text: string,
  lang: Language
): Promise<CompressedResult> {
  const raw = encoder.encode(text);
  const rawBytes = raw.byteLength;
  const langBit = lang === 'en' ? 1 : 0;

  let bestAlg = 0;
  let bestPayload: Uint8Array = raw;

  if (rawBytes >= 12) {
    const dictOnly = dictEncodeBytes(raw, lang);
    if (dictOnly.byteLength < bestPayload.byteLength) {
      bestAlg = 1;
      bestPayload = dictOnly;
    }

    const [deflatedRaw, deflatedDict] = await Promise.all([
      deflateRaw(raw),
      deflateRaw(dictOnly),
    ]);

    if (deflatedRaw && deflatedRaw.byteLength < bestPayload.byteLength) {
      bestAlg = 2;
      bestPayload = deflatedRaw;
    }
    if (deflatedDict && deflatedDict.byteLength < bestPayload.byteLength) {
      bestAlg = 3;
      bestPayload = deflatedDict;
    }
  }

  const out = new Uint8Array(1 + bestPayload.byteLength);
  out[0] = (bestAlg & 0x0f) | (langBit << 4);
  out.set(bestPayload, 1);

  return {
    bytes: out,
    meta: {
      alg: bestAlg,
      lang,
      rawBytes,
      storedBytes: out.byteLength,
    },
  };
}

export async function decompressText(bytes: Uint8Array): Promise<{
  text: string;
  alg: number;
  lang: Language;
}> {
  if (!bytes || bytes.byteLength === 0) {
    return { text: '', alg: 0, lang: 'pt' };
  }
  const header = bytes[0];
  const alg = header & 0x0f;
  const lang: Language = ((header >> 4) & 0x01) === 1 ? 'en' : 'pt';
  const payload = bytes.subarray(1);

  let raw: Uint8Array;
  if (alg === 0) {
    raw = payload;
  } else if (alg === 1) {
    raw = dictDecodeBytes(payload, lang);
  } else if (alg === 2) {
    raw = await inflateRaw(payload);
  } else if (alg === 3) {
    const inflated = await inflateRaw(payload);
    raw = dictDecodeBytes(inflated, lang);
  } else {
    throw new Error(`Unsupported compression algorithm: ${alg}`);
  }

  return { text: decoder.decode(raw), alg, lang };
}

export function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, Math.min(i + chunkSize, bytes.length));
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

export function fromBase64Url(str: string): Uint8Array {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  const binary = atob(padded + '='.repeat(padLen));
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

export function algLabel(alg: number, lang: Language): string {
  if (lang === 'pt') {
    switch (alg) {
      case 0: return 'UTF-8 direto (texto curto)';
      case 1: return 'Dicionário lexical';
      case 2: return 'Deflate-Raw';
      case 3: return 'Dicionário + Deflate-Raw';
      default: return 'Desconhecido';
    }
  }
  switch (alg) {
    case 0: return 'Direct UTF-8 (short text)';
    case 1: return 'Lexical Dictionary';
    case 2: return 'Deflate-Raw';
    case 3: return 'Dictionary + Deflate-Raw';
    default: return 'Unknown';
  }
}
