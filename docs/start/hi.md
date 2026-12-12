[English](../../README.md)  ·  [简体中文](../../README.zh-CN.md)  ·  [日本語](../../README.ja.md)  ·  [🌐](README.md)

# CrossMem · हिन्दी

**दूसरे क्लाइंट में काम जारी रखें**

प्रोजेक्ट की प्रगति, जाँच के नतीजे और अगला कदम अपने कंप्यूटर पर सहेजें। सहायक बदलने पर वही टास्क कार्ड खोलें।

## त्वरित स्थापना

Git · Node.js 24 LTS · npm

`codex` की जगह अपने क्लाइंट का नाम लिखें। क्लाइंट दोबारा खोलें और प्लगइन व हुक की सेटिंग जाँचें।

```sh
git clone --depth 1 https://github.com/liuxiufan1-cell/crossmem.git
cd crossmem
npm ci
npm run build
npm run setup -- --clients codex
npm run doctor
npm run ui
```

| Codex | Claude Code | Antigravity | Hermes |
| :---: | :---: | :---: | :---: |
| `codex` | `claude` | `antigravity` | `hermes` |

## दूसरे क्लाइंट में काम जारी रखें

> ① इस प्रोजेक्ट के जाँचे गए नतीजे और अगला कदम सहेजो।

> ② टास्क #42 को आगे बढ़ाने से पहले प्रोजेक्ट और बाकी काम की पुष्टि करो।

अपने टास्क की असली संख्या लिखें। इतिहास में सिर्फ़ सहेजी गई जानकारी दिखाई देती है।

## मॉडल और अपडेट

कीवर्ड खोज के लिए मॉडल ज़रूरी नहीं है। Windows x64 पर स्थानीय अर्थ-आधारित खोज चालू कर सकते हैं। अपडेट से पहले नोट्स, सेटिंग और स्टेट फ़ोल्डर का बैकअप लें।

MiniLM · E5 Base · BGE-M3  |  `npm run update`

**इंटरफ़ेस की भाषाएँ** · English · 简体中文 · 日本語

[v0.4.0](https://github.com/liuxiufan1-cell/crossmem/releases/tag/v0.4.0) · [MCP](../../README.md#tools) · [MIT](../../LICENSE)
