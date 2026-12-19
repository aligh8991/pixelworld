// The pixel icons of the traits and the genes (see shared/traits.ts), in the same form as the icons of pixelIcons.tsx: rows of letters, a dot is empty.
// trait0 to trait29 are the traits in the order of the catalog, gene0 to gene7 the genes, and dna is the icon of the tab that shows them.
interface Art {
  rows: string[];
  palette: Record<string, string>;
}

// the same twisted ladder for every gene, in the colours of the gene
const HELIX = ['aa.....bb', '.aa...bb.', '..aarbb..', '...aab...', '...bba...', '..bbraa..', '.bb...aa.', 'bb.....aa'];

function helix(a: string, b: string): Art {
  return { rows: HELIX, palette: { a, b, r: '#f4f4f4' } };
}

export const TRAIT_ICONS: Record<string, Art> = {
  // strong: a dumbbell
  trait0: { rows: ['gg.....gg', 'ggdddddgg', 'ggdddddgg', 'gg.....gg'], palette: { g: '#8f8c9a', d: '#3a3040' } },
  // weak: a feather
  trait1: { rows: ['......ww.', '....wwww.', '...wwwww.', '..wwwww..', '.wwwww...', 'dwww.....', 'd........'], palette: { w: '#e8e4d8', d: '#8a7a5a' } },
  // fast: a boot with speed lines
  trait2: { rows: ['.....bbb.', '.....bbb.', 'y....bbb.', 'yy...bbbb', '.y..bbbbb', 'y...ddddd'], palette: { b: '#8a5a30', d: '#3e2a1a', y: '#ffd23a' } },
  // slow: a snail
  trait3: { rows: ['....sss..', '...sSSSs.', '..bsSsSs.', 'bbbbsssbb', 'bbbbbbbbb', 'b.......b'], palette: { s: '#b0703a', S: '#e8c080', b: '#8aa860' } },
  // tough: a shield with a heart
  trait4: { rows: ['ddddddddd', 'dcccccccd', 'dccrrrccd', 'dccrrrccd', '.dccrccd.', '..dccd...'], palette: { d: '#2a1f2d', c: '#8a9ab8', r: '#d23a3a' } },
  // fragile: a cracked egg
  trait5: { rows: ['...www...', '..wwwww..', '.wwwkwww.', '.wwkkwww.', '.wwwkkww.', '.wwwwkww.', '..wwwww..', '...www...'], palette: { w: '#f1ece2', k: '#6b5a4a' } },
  // long-lived: an hourglass full of sand
  trait6: { rows: ['ddddddddd', '.dsssssd.', '..dsssd..', '...dsd...', '...dsd...', '..dsssd..', '.dsssssd.', 'ddddddddd'], palette: { d: '#6b4a2a', s: '#f2c230' } },
  // short-lived: a candle burning down
  trait7: { rows: ['....y....', '....o....', '...www...', '...www...', '..wwwww..', '..wwwww..', '.ddddddd.'], palette: { y: '#ffd23a', o: '#e8803a', w: '#f4ecd8', d: '#8a8a8a' } },
  // fertile: a flower in bloom
  trait8: { rows: ['...ppp...', '.pppyppp.', '.ppyyypp.', '.pppyppp.', '...ppp...', '....g....', '..gg.gg..', '....g....'], palette: { p: '#f080b0', y: '#ffd23a', g: '#3fa04a' } },
  // infertile: a withered flower
  trait9: { rows: ['...ppp...', '.pp.y.pp.', '..ppyyp..', '...pyp...', '....g....', '...gg.g..', '....g....'], palette: { p: '#8a8070', y: '#a09060', g: '#6b6a50' } },
  // wise: an open book
  trait10: { rows: ['pppp.pppp', 'pllp.pllp', 'pllp.pllp', 'pllp.pllp', 'pppp.pppp', 'bbbbbbbbb'], palette: { p: '#8a5a30', l: '#f4ecd8', b: '#6b4a2a' } },
  // dull: a grey cloud
  trait11: { rows: ['...ggg...', '.ggggggg.', 'ggggggggg', '.ggggggg.'], palette: { g: '#9a9aa8' } },
  // clever: a light bulb
  trait12: { rows: ['..yyyyy..', '.yyYyyyy.', '.yyyyyyy.', '..yyyyy..', '...ggg...', '...ggg...', '....d....'], palette: { y: '#ffd23a', Y: '#fff4a8', g: '#8f8c9a', d: '#3a3040' } },
  // ambitious: an arrow that points up
  trait13: { rows: ['....y....', '...yyy...', '..yyyyy..', '.yyyyyyy.', '...yyy...', '...yyy...', '...yyy...'], palette: { y: '#f2a030' } },
  // content: a smiling face
  trait14: { rows: ['..yyyyy..', '.yyyyyyy.', 'yykyyykyy', 'yyyyyyyyy', 'ykyyyyyky', 'yyykkkyyy', '.yyyyyyy.', '..yyyyy..'], palette: { y: '#ffd23a', k: '#3a2a1c' } },
  // kind: a pink heart
  trait15: { rows: ['.pp...pp.', 'pPpp.pppp', 'ppppppppp', 'ppppppppp', '.ppppppp.', '..ppppp..', '...ppp...', '....p....'], palette: { p: '#e8709a', P: '#ffb8d0' } },
  // cruel: a dark heart with a crack
  trait16: { rows: ['.kk...kk.', 'kKkk.kkkk', 'kkkkwkkkk', 'kkkwkkkkk', '.kkkwkkk.', '..kkwkk..', '...kkk...', '....k....'], palette: { k: '#4a3a5a', K: '#7a6a8a', w: '#d8d0e0' } },
  // brave: a sword
  trait17: { rows: ['....s....', '....s....', '....s....', '....s....', '....s....', '..hhhhh..', '....g....', '....g....'], palette: { s: '#dfe6f2', h: '#c79a3a', g: '#6b4a2a' } },
  // cowardly: a white flag
  trait18: { rows: ['pwwwww...', 'pwwwww...', 'pwwwww...', 'p........', 'p........', 'p........', 'p........'], palette: { p: '#6b4a2a', w: '#f4f4f4' } },
  // industrious: a hammer
  trait19: { rows: ['..hhhhh..', '..hhhhh..', '....g....', '....g....', '....g....', '....g....', '....g....'], palette: { h: '#8f8c9a', g: '#8a5a30' } },
  // lazy: a Z for sleep
  trait20: { rows: ['zzzzzzz..', '.....z...', '....z....', '...z.....', '..z......', 'zzzzzzz..'], palette: { z: '#6a8ad8' } },
  // charismatic: a speech bubble
  trait21: { rows: ['.wwwwwww.', 'wwwwwwwww', 'wwkwkwkww', 'wwwwwwwww', '.wwwwwww.', '..ww.....', '.w.......'], palette: { w: '#f4ecd8', k: '#6b4a2e' } },
  // hotheaded: a flame
  trait22: { rows: ['....r....', '...rr.r..', '..rrrrrr.', '.rroooorr', '.rooyyoor', '..rooooo.', '...ooo...'], palette: { r: '#d23a3a', o: '#f08a2a', y: '#ffd23a' } },
  // loyal: a paw print
  trait23: { rows: ['pp.pp.pp.', 'pp.pp.pp.', '.........', '..ppppp..', '.ppppppp.', '.ppppppp.', '..ppppp..'], palette: { p: '#5a4a3a' } },
  // pious: a cross
  trait24: { rows: ['....y....', '....y....', '..yyyyy..', '....y....', '....y....', '....y....', '....y....'], palette: { y: '#f2d23a' } },
  // lucky: a four-leaf clover
  trait25: { rows: ['.gg...gg.', 'gggg.gggg', '.ggggggg.', 'gggg.gggg', '.gg...gg.', '....s....', '....s....'], palette: { g: '#3fa04a', s: '#2a6a30' } },
  // unlucky: a storm cloud with a bolt
  trait26: { rows: ['..ggggg..', '.ggggggg.', 'ggggggggg', '.ggggggg.', '....yy...', '...yy....', '...y.....'], palette: { g: '#6a6a7a', y: '#ffd23a' } },
  // blessed: a halo over a head
  trait27: { rows: ['..yyyyy..', '.y.....y.', '..yyyyy..', '...sss...', '..sssss..', '..sssss..', '.wwwwwww.', 'wwwwwwwww'], palette: { y: '#ffd23a', s: '#f0c7a0', w: '#f4f4ff' } },
  // cursed: a purple skull
  trait28: { rows: ['..wwwww..', '.wwwwwww.', 'wwwwwwwww', 'wkkwwwkkw', 'wkkwwwkkw', 'wwwwkwwww', '.wwwwwww.', '..wkwkw..', '..wkwkw..'], palette: { w: '#b8a0d8', k: '#2a1f2d' } },
  // wanderer: a compass
  trait29: { rows: ['..ddddd..', '.dwwrwwd.', 'dwwwrwwwd', 'dwwwrwwwd', 'dwwwkwwwd', 'dwwwkwwwd', '.dwwkwwd.', '..ddddd..'], palette: { d: '#6b4a2e', w: '#f4ecd8', r: '#d23a3a', k: '#3a3a4a' } },
  // the genes: health, lifespan, speed, damage, fertility, intelligence, mutagenic, harmful
  gene0: helix('#d23a3a', '#ff9a9a'),
  gene1: helix('#f2c230', '#fff4a8'),
  gene2: helix('#3a9ad9', '#a8e0ff'),
  gene3: helix('#e8803a', '#ffd0a0'),
  gene4: helix('#e8709a', '#ffc0d8'),
  gene5: helix('#6a5ad8', '#c0b8ff'),
  gene6: helix('#4fb04a', '#c0f080'),
  gene7: helix('#7a3a9a', '#3a2a4a'),
  // the tab for traits and genes
  dna: helix('#3f7fd9', '#9acbff'),
};
