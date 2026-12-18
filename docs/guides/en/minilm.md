[← CrossMem](../../../README.md) · [Installation](../../../README.md#start) · [简体中文](../zh/minilm.md) / English / [日本語](../ja/minilm.md)

# MiniLM

**[CrossMem v0.4.1](../../RELEASE-v0.4.1.md#en)**　·　Screenshots from v0.4.0　·　Local retrieval models　·　[ModelScope](https://modelscope.cn/models/Xenova/paraphrase-multilingual-MiniLM-L12-v2) · [Hugging Face](https://huggingface.co/Xenova/paraphrase-multilingual-MiniLM-L12-v2) · [Model card](https://huggingface.co/sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2)

| What you need | Where it runs | Jump to |
| --- | --- | --- |
| Windows x64 · ~1 GB free | Local | [Verify](#verify) · [Technical reference](#technical) |

Start here for short notes or limited memory. Try E5 Base if a known result is missing across languages.

> One-click model setup in v0.4.1 runs on Windows x64 CPUs. A dedicated GPU is optional. Basic search is available on macOS and Linux.

| Model | Model files | Suggested RAM | Suggested free disk |
| --- | ---: | ---: | ---: |
| **MiniLM** | 135 MB | 8 GB | 1 GB |
| [E5 Base](e5-base.md) | 296 MB | 12 GB | 1.5 GB |
| [BGE-M3](bge-m3.md) | 587 MB | 16 GB | 2 GB |

The first installation also downloads a shared runtime of about 390 MB. Allow extra space for the index. The table gives estimates.

## Step by step

Run `npm run ui` in the installation folder containing `package.json`. Keep the terminal open. For a first install, follow the installation link above to build and initialize CrossMem.

1. Check that `npm -v` and `curl.exe --version` work. Open **Local models** in the sidebar.
2. Select **MiniLM** and click **Download and enable** or **Switch and enable**. Selecting a card only previews it.
3. Keep the window open through download, verification and indexing. Look for **Active** on the chosen model.

![MiniLM · Local retrieval models](../images/legacy-en.png)

<a id="verify"></a>

## Verify and troubleshoot

Pick a task with a known title. Find it by ID, then try a paraphrase or another language. Compare the project, ID and evidence. An ID match alone does not verify semantic search.

If setup fails, check the reported stage, connectivity, free disk space and write access. To return to basic search, select the active model and click **Pause**.

<a id="technical"></a>

## Technical reference

**Internal ID** `legacy`　·　Candidate pool 10 → 20　·　Revision lookback 1

The repository links are for reference. Settings downloads pinned files from ModelScope and verifies SHA-256.

[File manifest](../../../src/search/model-catalog.ts) · [Retrieval policy](../../../src/search/retrieval-policy.ts)

---

[← CrossMem](../../../README.md) · [Installation](../../../README.md#start) · [简体中文](../zh/minilm.md) / English / [日本語](../ja/minilm.md)
