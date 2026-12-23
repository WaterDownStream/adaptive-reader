(function (global) {
  "use strict";

  const Core = {};
  const WORD_RE = (() => {
    try { return new RegExp("[\\p{L}\\p{M}\\p{N}]+", "gu"); }
    catch (_) { return /[A-Za-z0-9\u00C0-\uFFFF]+/g; }
  })();

  Core.escapeHtml = function (value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;")
      .replace(/>/g, "&gt;").replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  };

  Core.decodeEntities = function (value) {
    return String(value || "")
      .replace(/&lt;/g, "<").replace(/&gt;/g, ">")
      .replace(/&quot;/g, '"').replace(/&apos;/g, "'")
      .replace(/&amp;/g, "&")
      .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
      .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)));
  };

  const graphemeSegmenter = global.Intl && Intl.Segmenter ? new Intl.Segmenter(undefined, {granularity:"grapheme"}) : null;
  Core.graphemes = function (word) {
    if (/^[\x00-\x7f]*$/.test(word)) return word.split('');
    if (graphemeSegmenter) {
      try { return Array.from(graphemeSegmenter.segment(word), x => x.segment); }
      catch (_) { }
    }
    const points = Array.from(word);
    const result = [];
    let combining;
    try { combining = new RegExp("^\\p{M}$", "u"); } catch (_) { combining = /^[\u0300-\u036f]$/; }
    for (const point of points) {
      if (result.length && combining.test(point)) result[result.length - 1] += point;
      else result.push(point);
    }
    return result;
  };

  Core.prefixLength = function (word, fraction, minimumWordLength) {
    const units = Core.graphemes(word);
    const min = Math.max(1, Number(minimumWordLength) || 1);
    const pct = Math.max(0, Math.min(75, Number(fraction) || 0));
    if (pct <= 0 || units.length < min) return 0;
    return Math.max(1, Math.min(units.length, Math.ceil(units.length * pct / 100)));
  };

  Core.tokenize = function (text) {
    const result = [];
    let last = 0;
    WORD_RE.lastIndex = 0;
    let match;
    while ((match = WORD_RE.exec(String(text))) !== null) {
      if (match.index > last) result.push({type: "separator", text: text.slice(last, match.index)});
      result.push({type: "word", text: match[0]});
      last = match.index + match[0].length;
    }
    if (last < text.length) result.push({type: "separator", text: text.slice(last)});
    return result;
  };

  Core.adaptiveHtml = function (text, profile) {
    const emphasis = Number(profile && profile.emphasis) || 0;
    const minimum = Number(profile && profile.minimumWord) || 1;
    const weight = Math.max(400, Math.min(900, Number(profile && profile.weight) || 700));
    if (emphasis <= 0) return Core.escapeHtml(text);
    return Core.tokenize(String(text)).map(token => {
      if (token.type !== "word") return Core.escapeHtml(token.text);
      const units = Core.graphemes(token.text);
      const n = units.length < minimum ? 0 : Math.max(1,Math.ceil(units.length*Math.min(75,emphasis)/100));
      if (!n) return Core.escapeHtml(token.text);
      return '<strong class="adaptive-prefix" style="font-weight:' + weight + '">' +
        Core.escapeHtml(units.slice(0, n).join("")) + "</strong>" +
        Core.escapeHtml(units.slice(n).join(""));
    }).join("");
  };

  Core.wordCount = function (text) {
    WORD_RE.lastIndex = 0;
    let count = 0;
    while (WORD_RE.exec(String(text))) count++;
    return count;
  };

  Core.bytesToUtf8 = function (bytes) {
    if (global.TextDecoder) return new TextDecoder("utf-8", {fatal: false}).decode(bytes);
    let binary = "";
    for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    try { return decodeURIComponent(escape(binary)); } catch (_) { return binary; }
  };

  Core.utf8ToBytes = function (text) {
    if (global.TextEncoder) return new TextEncoder().encode(String(text));
    const binary = unescape(encodeURIComponent(String(text)));
    return Uint8Array.from(binary, ch => ch.charCodeAt(0));
  };

  Core.base64ToBytes = function (base64) {
    const clean = String(base64 || "").replace(/\s/g, "");
    const binary = atob(clean);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes;
  };

  Core.bytesToBase64 = function (bytes) {
    let binary = "";
    for (let i = 0; i < bytes.length; i += 0x6000) {
      binary += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x6000));
    }
    return btoa(binary);
  };

  function readU16(data, offset) { return data[offset] | (data[offset + 1] << 8); }
  function readU32(data, offset) { return (data[offset] | (data[offset + 1] << 8) | (data[offset + 2] << 16) | (data[offset + 3] << 24)) >>> 0; }

  // Small, dependency-free DEFLATE decoder. Supports stored, fixed and dynamic blocks.
  Core.inflateRaw = function (input, expectedSize) {
    const LIMIT=32*1024*1024;
    if(expectedSize>LIMIT)throw new Error('A document component exceeds the 32 MB expansion limit');
    let pos = 0, bitbuf = 0, bitcount = 0;
    let output = new Uint8Array(Math.min(LIMIT,Math.max(1024, expectedSize || input.length * 3)));
    let out = 0;
    const ensure = n => {
      if(out+n>LIMIT)throw new Error('A document component exceeds the 32 MB expansion limit');
      if (out + n <= output.length) return;
      let length = output.length;
      while (length < out + n) length *= 2;
      const grown = new Uint8Array(length); grown.set(output); output = grown;
    };
    const bits = n => {
      while (bitcount < n) {
        if (pos >= input.length) throw new Error("Truncated DEFLATE stream");
        bitbuf |= input[pos++] << bitcount; bitcount += 8;
      }
      const value = bitbuf & ((1 << n) - 1);
      bitbuf >>>= n; bitcount -= n; return value;
    };
    const align = () => { bitbuf = 0; bitcount = 0; };
    const reverse = (value, width) => {
      let result = 0;
      for (let i = 0; i < width; i++) { result = (result << 1) | (value & 1); value >>>= 1; }
      return result;
    };
    const table = lengths => {
      let max = 0;
      for (const len of lengths) max = Math.max(max, len);
      const counts = new Uint16Array(max + 1);
      for (const len of lengths) if (len) counts[len]++;
      const next = new Uint32Array(max + 1);
      let code = 0;
      for (let len = 1; len <= max; len++) { code = (code + counts[len - 1]) << 1; next[len] = code; }
      const lookup = new Map();
      for (let symbol = 0; symbol < lengths.length; symbol++) {
        const len = lengths[symbol];
        if (len) lookup.set(len + ":" + reverse(next[len]++, len), symbol);
      }
      return {max, lookup};
    };
    const symbol = t => {
      let code = 0;
      for (let len = 1; len <= t.max; len++) {
        code |= bits(1) << (len - 1);
        const hit = t.lookup.get(len + ":" + code);
        if (hit !== undefined) return hit;
      }
      throw new Error("Invalid Huffman code");
    };
    const lengthBase = [3,4,5,6,7,8,9,10,11,13,15,17,19,23,27,31,35,43,51,59,67,83,99,115,131,163,195,227,258];
    const lengthExtra = [0,0,0,0,0,0,0,0,1,1,1,1,2,2,2,2,3,3,3,3,4,4,4,4,5,5,5,5,0];
    const distBase = [1,2,3,4,5,7,9,13,17,25,33,49,65,97,129,193,257,385,513,769,1025,1537,2049,3073,4097,6145,8193,12289,16385,24577];
    const distExtra = [0,0,0,0,1,1,2,2,3,3,4,4,5,5,6,6,7,7,8,8,9,9,10,10,11,11,12,12,13,13];
    let finalBlock = false;
    while (!finalBlock) {
      finalBlock = !!bits(1);
      const kind = bits(2);
      if (kind === 0) {
        align();
        if (pos + 4 > input.length) throw new Error("Truncated stored block");
        const len = readU16(input, pos), inv = readU16(input, pos + 2); pos += 4;
        if (((len ^ 0xffff) & 0xffff) !== inv) throw new Error("Invalid stored block length");
        ensure(len); output.set(input.subarray(pos, pos + len), out); out += len; pos += len;
        continue;
      }
      if (kind === 3) throw new Error("Reserved DEFLATE block type");
      let litLengths, distLengths;
      if (kind === 1) {
        litLengths = new Array(288).fill(0).map((_, i) => i <= 143 ? 8 : i <= 255 ? 9 : i <= 279 ? 7 : 8);
        distLengths = new Array(32).fill(5);
      } else {
        const hlit = bits(5) + 257, hdist = bits(5) + 1, hclen = bits(4) + 4;
        const order = [16,17,18,0,8,7,9,6,10,5,11,4,12,3,13,2,14,1,15];
        const codeLengths = new Array(19).fill(0);
        for (let i = 0; i < hclen; i++) codeLengths[order[i]] = bits(3);
        const codeTable = table(codeLengths), lengths = [];
        while (lengths.length < hlit + hdist) {
          const s = symbol(codeTable);
          if (s <= 15) lengths.push(s);
          else if (s === 16) {
            if (!lengths.length) throw new Error("Invalid repeated code length");
            const value = lengths[lengths.length - 1], repeat = bits(2) + 3;
            for (let i = 0; i < repeat; i++) lengths.push(value);
          } else if (s === 17) {
            const repeat = bits(3) + 3; for (let i = 0; i < repeat; i++) lengths.push(0);
          } else {
            const repeat = bits(7) + 11; for (let i = 0; i < repeat; i++) lengths.push(0);
          }
        }
        litLengths = lengths.slice(0, hlit); distLengths = lengths.slice(hlit, hlit + hdist);
      }
      const litTable = table(litLengths), distTable = table(distLengths);
      while (true) {
        const s = symbol(litTable);
        if (s < 256) { ensure(1); output[out++] = s; continue; }
        if (s === 256) break;
        if (s < 257 || s > 285) throw new Error("Invalid length symbol");
        const li = s - 257;
        const length = lengthBase[li] + (lengthExtra[li] ? bits(lengthExtra[li]) : 0);
        const ds = symbol(distTable);
        if (ds >= distBase.length) throw new Error("Invalid distance symbol");
        const distance = distBase[ds] + (distExtra[ds] ? bits(distExtra[ds]) : 0);
        if (distance > out) throw new Error("DEFLATE distance exceeds output");
        ensure(length);
        for (let i = 0; i < length; i++) output[out] = output[out++ - distance];
      }
    }
    return output.slice(0, out);
  };

  Core.readZip = function (bytes,xmlOnly) {
    let eocd = -1;
    for (let i = Math.max(0, bytes.length - 65557); i <= bytes.length - 22; i++) {
      if (readU32(bytes, i) === 0x06054b50) eocd = i;
    }
    if (eocd < 0) throw new Error("This Office file is not a valid ZIP package");
    const count = readU16(bytes, eocd + 10);
    if(count>10000)throw new Error('This document contains too many archive entries');
    const centralOffset = readU32(bytes, eocd + 16);
    let cursor = centralOffset;
    const entries = Object.create(null);
    let expanded=0;
    for (let index = 0; index < count; index++) {
      if(cursor+46>bytes.length)throw new Error('Truncated ZIP directory');
      if (readU32(bytes, cursor) !== 0x02014b50) throw new Error("Malformed ZIP directory");
      const method = readU16(bytes, cursor + 10);
      const compressedSize = readU32(bytes, cursor + 20);
      const rawSize = readU32(bytes, cursor + 24);
      const nameLength = readU16(bytes, cursor + 28);
      const extraLength = readU16(bytes, cursor + 30);
      const commentLength = readU16(bytes, cursor + 32);
      const localOffset = readU32(bytes, cursor + 42);
      const name = Core.bytesToUtf8(bytes.subarray(cursor + 46, cursor + 46 + nameLength));
      const next=cursor+46+nameLength+extraLength+commentLength;
      if(next>bytes.length)throw new Error('Truncated ZIP entry name');
      if(xmlOnly&&!/\.(xml|rels)$/i.test(name)){cursor=next;continue;}
      if(readU16(bytes,cursor+8)&1)throw new Error('Encrypted Office files must be decrypted before import');
      expanded+=rawSize;
      if(rawSize>32*1024*1024||expanded>64*1024*1024)throw new Error('Expanded document text exceeds the 64 MB safety limit');
      if(localOffset+30>bytes.length)throw new Error('Invalid ZIP entry offset');
      if (readU32(bytes, localOffset) !== 0x04034b50) throw new Error("Malformed ZIP entry");
      const localName = readU16(bytes, localOffset + 26), localExtra = readU16(bytes, localOffset + 28);
      const dataStart = localOffset + 30 + localName + localExtra;
      if(dataStart+compressedSize>bytes.length)throw new Error('Truncated ZIP entry content');
      const compressed = bytes.subarray(dataStart, dataStart + compressedSize);
      let data;
      if (method === 0) data = compressed.slice();
      else if (method === 8) data = Core.inflateRaw(compressed, rawSize);
      else throw new Error("Unsupported ZIP compression method " + method);
      if(data.length!==rawSize)throw new Error('ZIP entry size does not match its header');
      entries[name] = data;
      cursor += 46 + nameLength + extraLength + commentLength;
    }
    return entries;
  };

  function xmlText(fragment) {
    const parts = [];
    String(fragment || "").replace(/<(?:w:t|a:t)(?:\s[^>]*)?>([\s\S]*?)<\/(?:w:t|a:t)>|<w:tab\s*\/>|<w:br(?:\s[^>]*)?\/>/g,
      (all, text) => { parts.push(text === undefined ? (all.indexOf("tab") >= 0 ? "\t" : "\n") : Core.decodeEntities(text)); return all; });
    return parts.join("");
  }

  function blockText(block) {
    if (!block) return "";
    if (block.type === "nativePdfPage") return "";
    if (block.type === "table") return (block.rows || []).map(row => row.join("\t")).join("\n");
    if (block.type === "list") return (block.items || []).join("\n");
    return block.text || "";
  }

  Core.sectionText = function (section) {
    return (section && section.blocks || []).map(blockText).join("\n\n");
  };

  Core.sectionWordCount = function (section) {
    if (section && Number.isInteger(section.wordCount) && section.wordCount >= 0) return section.wordCount;
    return Core.wordCount(Core.sectionText(section));
  };

  Core.readingMinutes = function (wordCount, wordsPerMinute) {
    const words = Math.max(0, Number(wordCount) || 0);
    const speed = Math.max(60, Number(wordsPerMinute) || 220);
    return words ? words / speed : 0;
  };

  Core.documentText = function (document) {
    return (document.sections || []).map(Core.sectionText).join("\n\n\f\n\n");
  };

  Core.makeDocument = function (title, type, sections, metadata) {
    const now = Date.now();
    const cleanSections = (sections || []).map((section, index) => {
      const blocks = (section.blocks || []).filter(block => block && (blockText(block).trim() || block.type === "spacer"));
      return {
        title: section.title || ((type === "PDF" ? "Page " : type === "PPTX" ? "Slide " : "Section ") + (index + 1)),
        sourcePosition: section.sourcePosition == null ? index + 1 : section.sourcePosition,
        blocks,
        wordCount: Number.isInteger(section.wordCount) ? section.wordCount : Core.wordCount(blocks.map(blockText).join(" "))
      };
    }).filter(section => section.blocks.length);
    return {
      id: "doc-" + now.toString(36) + "-" + Math.random().toString(36).slice(2, 8),
      title: title || "Untitled document", type: type || "TEXT",
      metadata: metadata || {}, sections: cleanSections.length ? cleanSections : [{title: "Empty", sourcePosition: 1, blocks: []}],
      createdAt: now, lastOpenedAt: now, currentSection: 0, bookmarks: []
    };
  };

  Core.parseText = function (name, text) {
    const paragraphs = String(text).replace(/\r\n?/g, "\n").split(/\n{2,}/)
      .map(value => ({type: "paragraph", text: value}));
    return Core.makeDocument(name.replace(/\.(txt|text)$/i, ""), "TXT", [{title: "Text", blocks: paragraphs}], {});
  };

  Core.parseMarkdown = function (name, text) {
    const lines = String(text).replace(/\r\n?/g, "\n").split("\n");
    const blocks = [];
    let paragraph = [], list = [], inCode = false, code = [];
    const flushP = () => { if (paragraph.length) { blocks.push({type: "paragraph", text: paragraph.join(" ")}); paragraph = []; } };
    const flushList = () => { if (list.length) { blocks.push({type: "list", items: list}); list = []; } };
    const cleanInline = value => value.replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/\[([^\]]+)\]\([^)]*\)/g, "$1").replace(/[*_~`]/g, "");
    for (const line of lines) {
      if (/^```/.test(line)) {
        flushP(); flushList();
        if (inCode) { blocks.push({type: "paragraph", text: code.join("\n"), code: true}); code = []; }
        inCode = !inCode; continue;
      }
      if (inCode) { code.push(line); continue; }
      const heading = line.match(/^(#{1,6})\s+(.+)/);
      const bullet = line.match(/^\s*(?:[-+*]|\d+[.)])\s+(.+)/);
      if (heading) { flushP(); flushList(); blocks.push({type: "heading", level: heading[1].length, text: cleanInline(heading[2])}); }
      else if (bullet) { flushP(); list.push(cleanInline(bullet[1])); }
      else if (!line.trim()) { flushP(); flushList(); }
      else { flushList(); paragraph.push(cleanInline(line.trim())); }
    }
    flushP(); flushList();
    return Core.makeDocument(name.replace(/\.md$/i, ""), "MD", [{title: "Markdown", blocks}], {});
  };

  function parseWordParagraph(xml) {
    const text = xmlText(xml);
    if (!text.trim()) return null;
    const style = (xml.match(/<w:pStyle[^>]*w:val="([^"]+)"/) || [])[1] || "";
    const heading = style.match(/Heading\s*([1-6])/i);
    if (heading) return {type: "heading", level: Number(heading[1]), text};
    if (/<w:numPr[\s>]/.test(xml)) return {type: "list", items: [text]};
    return {type: "paragraph", text};
  }

  Core.parseDocx = function (name, bytes) {
    const zip = Core.readZip(bytes,true);
    if (!zip["word/document.xml"]) throw new Error("DOCX has no word/document.xml");
    const xml = Core.bytesToUtf8(zip["word/document.xml"]);
    const body = (xml.match(/<w:body[\s>][\s\S]*?<\/w:body>/) || [xml])[0];
    const blocks = [];
    const tokenRe = /<w:p(?:\s[^>]*)?>[\s\S]*?<\/w:p>|<w:tbl(?:\s[^>]*)?>[\s\S]*?<\/w:tbl>/g;
    let token;
    while ((token = tokenRe.exec(body))) {
      const value = token[0];
      if (value.startsWith("<w:tbl")) {
        const rows = [];
        value.replace(/<w:tr(?:\s[^>]*)?>([\s\S]*?)<\/w:tr>/g, (_, row) => {
          const cells = [];
          row.replace(/<w:tc(?:\s[^>]*)?>([\s\S]*?)<\/w:tc>/g, (_2, cell) => { cells.push(xmlText(cell)); return _2; });
          if (cells.length) rows.push(cells); return _;
        });
        if (rows.length) blocks.push({type: "table", rows});
      } else {
        const block = parseWordParagraph(value);
        if (block && block.type === "list" && blocks.length && blocks[blocks.length - 1].type === "list") blocks[blocks.length - 1].items.push(block.items[0]);
        else if (block) blocks.push(block);
      }
    }
    const sections = [];
    let current = {title: name.replace(/\.docx$/i, ""), blocks: []};
    for (const block of blocks) {
      if (block.type === "heading" && block.level === 1 && current.blocks.length) {
        sections.push(current); current = {title: block.text, blocks: [block]};
      } else { if (block.type === "heading" && block.level === 1) current.title = block.text; current.blocks.push(block); }
    }
    if (current.blocks.length) sections.push(current);
    const supplements = [
      ["Headers", /^word\/header\d+\.xml$/], ["Footers", /^word\/footer\d+\.xml$/],
      ["Footnotes", /^word\/footnotes\.xml$/], ["Endnotes", /^word\/endnotes\.xml$/]
    ];
    for (const [title, pattern] of supplements) {
      const content = Object.keys(zip).filter(path => pattern.test(path)).map(path => xmlText(Core.bytesToUtf8(zip[path]))).filter(Boolean).join("\n\n");
      if (content.trim()) sections.push({title, blocks: [{type: "paragraph", text: content}]});
    }
    return Core.makeDocument(name.replace(/\.docx$/i, ""), "DOCX", sections, {structuralExtraction: true});
  };

  Core.parsePptx = function (name, bytes) {
    const zip = Core.readZip(bytes,true);
    const slideNames = Object.keys(zip).filter(path => /^ppt\/slides\/slide\d+\.xml$/.test(path))
      .sort((a,b) => Number(a.match(/\d+/)[0]) - Number(b.match(/\d+/)[0]));
    if (!slideNames.length) throw new Error("PPTX contains no slides");
    const sections = slideNames.map((path, index) => {
      const xml = Core.bytesToUtf8(zip[path]);
      const paragraphs = [];
      xml.replace(/<a:p(?:\s[^>]*)?>([\s\S]*?)<\/a:p>/g, (_, paragraph) => {
        const text = xmlText(paragraph).trim();
        if (text) paragraphs.push(text); return _;
      });
      const title = paragraphs[0] || "Slide " + (index + 1);
      const blocks = [];
      if (paragraphs.length) blocks.push({type: "heading", level: 1, text: paragraphs[0]});
      if (paragraphs.length > 1) blocks.push({type: "list", items: paragraphs.slice(1)});
      const notesPath = "ppt/notesSlides/notesSlide" + (index + 1) + ".xml";
      if (zip[notesPath]) {
        const notes = [];
        Core.bytesToUtf8(zip[notesPath]).replace(/<a:p(?:\s[^>]*)?>([\s\S]*?)<\/a:p>/g, (_, p) => {
          const value = xmlText(p).trim(); if (value && value !== String(index + 1)) notes.push(value); return _;
        });
        if (notes.length) { blocks.push({type: "heading", level: 3, text: "Speaker notes"}); blocks.push({type: "paragraph", text: notes.join("\n")}); }
      }
      return {title, sourcePosition: index + 1, blocks};
    });
    const document = Core.makeDocument(name.replace(/\.pptx$/i, ""), "PPTX", sections, {slideMode: true});
    document.sections = sections; // Empty slides still count and remain navigable.
    return document;
  };

  function latin1(bytes) {
    let text = "";
    for (let i = 0; i < bytes.length; i += 0x6000) text += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x6000));
    return text;
  }

  function pdfString(value) {
    return value.replace(/\\([0-7]{1,3})/g, (_, oct) => String.fromCharCode(parseInt(oct, 8)))
      .replace(/\\n/g, "\n").replace(/\\r/g, "\r").replace(/\\t/g, "\t")
      .replace(/\\b/g, "\b").replace(/\\f/g, "\f")
      .replace(/\\([()\\])/g, "$1").replace(/\\\r?\n/g, "");
  }

  function extractPdfText(stream) {
    const chunks = [];
    const addLiteral = value => { const clean = pdfString(value); if (clean) chunks.push(clean); };
    const operator = /\[((?:[^\]\\]|\\.)*)\]\s*TJ|\(((?:[^()\\]|\\.|\((?:[^()\\]|\\.)*\))*)\)\s*(?:Tj|'|")|<([0-9A-Fa-f\s]+)>\s*Tj|(?:T\*|[-\d.]+\s+[-\d.]+\s+T[dD]|ET)\b/g;
    let match;
    while ((match = operator.exec(stream))) {
      if (match[1] != null) {
        match[1].replace(/\(((?:[^()\\]|\\.)*)\)/g, (_, value) => { addLiteral(value); return _; });
      } else if (match[2] != null) addLiteral(match[2]);
      else if (match[3] != null) {
        const hex = match[3].replace(/\s/g, "");
        let text = "";
        if (hex.startsWith("FEFF")) {
          for (let i = 4; i + 3 < hex.length; i += 4) text += String.fromCharCode(parseInt(hex.slice(i, i + 4), 16));
        } else for (let i = 0; i + 1 < hex.length; i += 2) text += String.fromCharCode(parseInt(hex.slice(i, i + 2), 16));
        if (text) chunks.push(text);
      } else if (chunks.length && !chunks[chunks.length - 1].endsWith("\n")) chunks.push("\n");
    }
    return chunks.join("").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  }

  Core.parsePdf = function (name, bytes) {
    const source = latin1(bytes);
    if (!source.startsWith("%PDF-")) throw new Error("Not a valid PDF header");
    if (/\/Encrypt\b/.test(source)) throw new Error("Password-protected PDFs are not supported");
    const objects = new Map();
    const objectRe = /(\d+)\s+(\d+)\s+obj\b([\s\S]*?)endobj/g;
    let match;
    while ((match = objectRe.exec(source))) objects.set(Number(match[1]), {body: match[3], order: match.index});
    const decodedStreams = new Map();
    const decodeObject = id => {
      if (decodedStreams.has(id)) return decodedStreams.get(id);
      const object = objects.get(id);
      if (!object) return "";
      const marker = object.body.match(/stream\r?\n/);
      if (!marker) return "";
      const startInBody = marker.index + marker[0].length;
      const endInBody = object.body.lastIndexOf("endstream");
      if (endInBody < startInBody) return "";
      let data = Uint8Array.from(object.body.slice(startInBody, endInBody), ch => ch.charCodeAt(0) & 255);
      if (/\/FlateDecode\b/.test(object.body.slice(0, marker.index))) {
        try { data = Core.inflateRaw(data); } catch (_) { decodedStreams.set(id, ""); return ""; }
      }
      const text = latin1(data); decodedStreams.set(id, text); return text;
    };
    const pages = Array.from(objects.entries()).filter(([,obj]) => /\/Type\s*\/Page\b/.test(obj.body) && !/\/Type\s*\/Pages\b/.test(obj.body))
      .sort((a,b) => a[1].order - b[1].order);
    const sections = [];
    for (let index = 0; index < pages.length; index++) {
      const body = pages[index][1].body;
      const refs = [];
      const contents = body.match(/\/Contents\s*(\[[\s\S]*?\]|\d+\s+\d+\s+R)/);
      if (contents) contents[1].replace(/(\d+)\s+\d+\s+R/g, (_, id) => { refs.push(Number(id)); return _; });
      const text = refs.map(id => extractPdfText(decodeObject(id))).filter(Boolean).join("\n\n");
      sections.push({title: "Page " + (index + 1), sourcePosition: index + 1, blocks: text ? [{type: "paragraph", text}] : []});
    }
    if (!sections.length) {
      const all = Array.from(objects.keys()).map(id => extractPdfText(decodeObject(id))).filter(Boolean);
      all.forEach((text, index) => sections.push({title: "Page " + (index + 1), sourcePosition: index + 1, blocks: [{type: "paragraph", text}]}));
    }
    const useful = sections.reduce((sum, section) => sum + (section.blocks[0] ? section.blocks[0].text.length : 0), 0);
    const scanned = useful < Math.max(40, sections.length * 8);
    const doc = Core.makeDocument(name.replace(/\.pdf$/i, ""), "PDF", sections, {scanned, extraction: "local-basic"});
    // Preserve source page count even when an individual page contains no text.
    doc.sections = sections.length ? sections : [{title: "Page 1", sourcePosition: 1, blocks: []}];
    return doc;
  };

  Core.parseFile = function (name, mime, bytes) {
    const lower = String(name || "").toLowerCase();
    if (lower.endsWith(".doc")) throw new Error("Legacy .doc is unsupported. Convert it to .docx first.");
    if (lower.endsWith(".ppt")) throw new Error("Legacy .ppt is unsupported. Convert it to .pptx first.");
    if (lower.endsWith(".docx") || /wordprocessingml/.test(mime)) return Core.parseDocx(name, bytes);
    if (lower.endsWith(".pptx") || /presentationml/.test(mime)) return Core.parsePptx(name, bytes);
    if (lower.endsWith(".pdf") || mime === "application/pdf") return Core.parsePdf(name, bytes);
    const text = Core.bytesToUtf8(bytes);
    if (lower.endsWith(".md") || /markdown/.test(mime)) return Core.parseMarkdown(name, text);
    if (lower.endsWith(".txt") || lower.endsWith(".text") || /^text\//.test(mime) || !lower.includes(".")) return Core.parseText(name, text);
    throw new Error("Unsupported file. Use TXT, Markdown, PDF, DOCX, or PPTX.");
  };

  Core.blockHtml = function (block, profile) {
    if (block.type === "heading") {
      const level = Math.max(1, Math.min(3, Number(block.level) || 2));
      return "<h" + level + ">" + Core.adaptiveHtml(block.text, profile) + "</h" + level + ">";
    }
    if (block.type === "list") return "<ul>" + (block.items || []).map(item => "<li>" + Core.adaptiveHtml(item, profile) + "</li>").join("") + "</ul>";
    if (block.type === "table") return "<table>" + (block.rows || []).map((row, ri) => "<tr>" + row.map(cell => "<" + (ri ? "td" : "th") + ">" + Core.adaptiveHtml(cell, profile) + "</" + (ri ? "td" : "th") + ">").join("") + "</tr>").join("") + "</table>";
    return "<p" + (block.code ? ' style="font-family:monospace"' : "") + ">" + Core.adaptiveHtml(block.text || "", profile).replace(/\n/g, "<br>") + "</p>";
  };

  Core.sectionHtml = function (section, profile) {
    return (section.blocks || []).map(block => Core.blockHtml(block, profile)).join("");
  };

  Core.exportHtml = function (document, profile) {
    const styles = "body{max-width:"+(profile.width||760)+"px;margin:40px auto;padding:0 24px;font-family:"+({system:"system-ui,sans-serif",serif:"Georgia,serif",humanist:"Trebuchet MS,sans-serif",mono:"monospace"}[profile.font]||"system-ui,sans-serif")+";font-size:" +
      (profile.fontSize || 19) + "px;line-height:" + (profile.lineHeight || 1.65) + ";color:#18191d}section{margin-bottom:4rem}.source{color:#6250ce;font-size:11px;text-transform:uppercase;letter-spacing:.12em}table{border-collapse:collapse;width:100%}td,th{border:1px solid #bbb;padding:.5em;text-align:left}p{white-space:pre-wrap}strong{font-weight:" + (profile.weight || 700) + "}";
    const body = (document.sections || []).map(section => "<section><div class=\"source\">" + Core.escapeHtml(section.title) + "</div>" + Core.sectionHtml(section, profile) + "</section>").join("\n");
    return "<!doctype html><html><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><title>" + Core.escapeHtml(document.title) + "</title><style>" + styles + "</style></head><body><h1>" + Core.escapeHtml(document.title) + "</h1>" + body + "</body></html>";
  };

  Core.effectiveScore = function (wpm, comprehension) {
    const c = Math.max(0, Math.min(1, Number(comprehension) || 0));
    // Smooth, monotonic comprehension gate: 0% -> 0, 50% -> 0.6, 100% -> 1.
    const factor = c === 0 ? 0 : c === 1 ? 1 : c * (1.4 - 0.4 * c);
    return Math.max(0, Number(wpm) || 0) * factor;
  };

  function mean(values) { return values.length ? values.reduce((a,b) => a + b, 0) / values.length : 0; }
  function sd(values) {
    if (values.length < 2) return 0;
    const m = mean(values); return Math.sqrt(values.reduce((sum,x) => sum + Math.pow(x-m,2),0)/(values.length-1));
  }
  Core.summarizeTrials = function (trials) {
    const groups = {};
    for (const trial of trials || []) {
      (groups[trial.profileId] || (groups[trial.profileId] = [])).push(trial);
    }
    return Object.keys(groups).map(profileId => {
      const rows = groups[profileId];
      const wpm = rows.map(row => row.wpm), comprehension = rows.map(row => row.comprehension), effective = rows.map(row => row.effective);
      const n = rows.length, avg = mean(effective), se = n > 1 ? sd(effective)/Math.sqrt(n) : 0;
      const critical = n === 2 ? 12.706 : n === 3 ? 4.303 : n === 4 ? 3.182 : n === 5 ? 2.776 : n > 5 ? 2.571 : 0;
      return {profileId, n, meanWpm: mean(wpm), meanComprehension: mean(comprehension), meanEffective: avg,
        ciLow: Math.max(0, avg - critical*se), ciHigh: avg + critical*se};
    }).sort((a,b) => b.meanEffective - a.meanEffective);
  };

  Core.shuffle = function (array, random) {
    const result = array.slice(), rng = random || Math.random;
    for (let i = result.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [result[i], result[j]] = [result[j], result[i]]; }
    return result;
  };

  global.AdaptiveCore = Core;
  if (typeof module !== "undefined" && module.exports) module.exports = Core;
})(typeof window !== "undefined" ? window : globalThis);
