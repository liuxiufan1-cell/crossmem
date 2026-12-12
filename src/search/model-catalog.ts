export type Tier = 'small' | 'base' | 'large' | 'legacy' | 'bge';
interface ModelSpec {
  repo: string;
  dim: number;
  files: Record<string, { size: number; sha256: string; revision: string }>;
}

// Pin each file, including models whose tokenizer and weights were committed separately.
export const models:Record<Tier, ModelSpec> = {
  "small": {
    "repo": "Xenova/multilingual-e5-small",
    "dim": 384,
    "files": {
      "config.json": {
        "size": 658,
        "sha256": "cb99455288675345e1a4f411438d5d0adbba5fbd3a67ea4fb03c015433b996c1",
        "revision": "a68f91cc31363a52c34be8cd041f2cdb10c44017"
      },
      "onnx/model_quantized.onnx": {
        "size": 118308185,
        "sha256": "f80102d3f2a1229f387d3c81909990d8945513e347b0eab049f7de3c6f98c193",
        "revision": "a68f91cc31363a52c34be8cd041f2cdb10c44017"
      },
      "tokenizer.json": {
        "size": 17082730,
        "sha256": "0b44a9d7b51c3c62626640cda0e2c2f70fdacdc25bbbd68038369d14ebdf4c39",
        "revision": "a68f91cc31363a52c34be8cd041f2cdb10c44017"
      },
      "tokenizer_config.json": {
        "size": 443,
        "sha256": "a1d6bc8734a6f635dc158508bef000f8e2e5a759c7d92f984b2c86e5ff53425b",
        "revision": "a68f91cc31363a52c34be8cd041f2cdb10c44017"
      }
    }
  },
  "base": {
    "repo": "Xenova/multilingual-e5-base",
    "dim": 768,
    "files": {
      "config.json": {
        "size": 686,
        "sha256": "4c27930e59106027abab56f7531c1fa6b14bbf31e8229ec36d68affa4e869bcd",
        "revision": "40cf2befb313b2e87fe797163d7a2b64d3766c0b"
      },
      "onnx/model_quantized.onnx": {
        "size": 278647662,
        "sha256": "df7a9a29309e3ad491e1783adf8baee710262cc06079c7cbab63c630277fac94",
        "revision": "40cf2befb313b2e87fe797163d7a2b64d3766c0b"
      },
      "tokenizer.json": {
        "size": 17082660,
        "sha256": "62c24cdc13d4c9952d63718d6c9fa4c287974249e16b7ade6d5a85e7bbb75626",
        "revision": "40cf2befb313b2e87fe797163d7a2b64d3766c0b"
      },
      "tokenizer_config.json": {
        "size": 418,
        "sha256": "efb5c0d09722e5fe59a462cd2a9976ee216d55b037597d997cd3fe833216da15",
        "revision": "40cf2befb313b2e87fe797163d7a2b64d3766c0b"
      }
    }
  },
  "large": {
    "repo": "Xenova/multilingual-e5-large",
    "dim": 1024,
    "files": {
      "config.json": {
        "size": 792,
        "sha256": "b509e517b78bc01ce8fba4827592354df3fd1b3e077fe663fb58b6b7bddd0751",
        "revision": "d07a74bd3580e56348fef2163a7fa2b60db611ff"
      },
      "onnx/model_quantized.onnx": {
        "size": 561768762,
        "sha256": "0a8d65db9a36f810ba5da15249f13145fcdc7890e6656f1fd38cd8b7c4db1fca",
        "revision": "3cae7ad3789db916645281ae9c5af27367fb550c"
      },
      "tokenizer.json": {
        "size": 17082660,
        "sha256": "62c24cdc13d4c9952d63718d6c9fa4c287974249e16b7ade6d5a85e7bbb75626",
        "revision": "3cae7ad3789db916645281ae9c5af27367fb550c"
      },
      "tokenizer_config.json": {
        "size": 418,
        "sha256": "efb5c0d09722e5fe59a462cd2a9976ee216d55b037597d997cd3fe833216da15",
        "revision": "3cae7ad3789db916645281ae9c5af27367fb550c"
      }
    }
  },
  "bge": {
    "repo": "Xenova/bge-m3",
    "dim": 1024,
    "files": {
      "config.json": {
        "size": 770,
        "sha256": "734a79bf12d388c1467a4e3ab625f45de7f6906cffcfb93a1eca1787504bed95",
        "revision": "0bccab823e9e294c2940cbed845be6b3292d61ae"
      },
      "onnx/model_quantized.onnx": {
        "size": 569694530,
        "sha256": "0826f8c1ab9edf1801db86c61919d4d108e8bfc0b809ec823ad366882ff0b77d",
        "revision": "7e30e09cb67a98e25630f931594609f1807c3568"
      },
      "tokenizer.json": {
        "size": 17082821,
        "sha256": "6710678b12670bc442b99edc952c4d996ae309a7020c1fa0096dd245c2faf790",
        "revision": "7e30e09cb67a98e25630f931594609f1807c3568"
      },
      "tokenizer_config.json": {
        "size": 1173,
        "sha256": "7e4c1cc848840aeccdd763458c18dd525eb0f795c992e00ebe9c28554e7db2d4",
        "revision": "7e30e09cb67a98e25630f931594609f1807c3568"
      }
    }
  },
  "legacy": {
    "repo": "Xenova/paraphrase-multilingual-MiniLM-L12-v2",
    "dim": 384,
    "files": {
      "config.json": {
        "size": 673,
        "sha256": "05b570bff786faa5c4604152aa16f19f77ed6dfc31e47dd0f3dd987078693ac7",
        "revision": "d56d66f3a4258284c268d113e0202d7ec9078f6c"
      },
      "tokenizer_config.json": {
        "size": 496,
        "sha256": "3f5961b9ac86288cccdb97f32fb848d6187c78e1603958c53f3ea1f296b7d8a2",
        "revision": "d56d66f3a4258284c268d113e0202d7ec9078f6c"
      },
      "tokenizer.json": {
        "size": 17082913,
        "sha256": "b60b6b43406a48bf3638526314f3d232d97058bc93472ff2de930d43686fa441",
        "revision": "d56d66f3a4258284c268d113e0202d7ec9078f6c"
      },
      "onnx/model_quantized.onnx": {
        "size": 118308126,
        "sha256": "66fc00f5f29afcaff34092e1bdd20008ca3918265a82fb9695a551e510cc4ebc",
        "revision": "d56d66f3a4258284c268d113e0202d7ec9078f6c"
      }
    }
  }
};
export const tiers = Object.keys(models) as Tier[];
export function tierOf(value:unknown):Tier {
  if (!tiers.includes(value as Tier)) throw new Error('Unknown model tier');
  return value as Tier;
}
