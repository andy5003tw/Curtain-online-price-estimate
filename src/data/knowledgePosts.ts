import { editorialPhotos } from './editorialPhotos';
import type { EditorialPhoto } from './editorialPhotos';

function illustratedIntro({ src, alt }: EditorialPhoto, content: string) {
  return `<div class="editorial-illustrated"><img class="editorial-thumbnail" src="${src}" alt="${alt}" width="448" height="336" loading="lazy" decoding="async"><div class="editorial-illustrated__copy">${content}</div></div>`;
}

export const knowledgeCategories = [
  { id: 'buying-guides', name: '空間挑選指南' },
  { id: 'product-deep-dives', name: '款式與材質解析' },
  { id: 'budgeting', name: '預算與價格分析' },
  { id: 'maintenance', name: '保養與清潔技巧' },
  { id: 'installation', name: '丈量與安裝指南' },
];

export const knowledgeTags = [
  '一般窗簾', '無縫紗簾', '蛇形窗簾', '醫院窗簾', '羅馬簾', '捲簾', 
  '鋁百葉窗簾', '木百葉窗簾', '竹簾', '風琴簾', '調光簾', '柔紗簾', '直立簾',
  '客廳窗簾', '臥室窗簾', '防潮', '遮光', '隔熱'
];

export interface FAQ {
  question: string;
  answer: string;
  icon?: 'options' | 'measure' | 'installation' | 'value' | 'quote' | 'blinds' | 'calculator' | 'materials' | 'location';
}

export interface KnowledgePost {
  id: string;
  title: string;
  description: string;
  category: string;
  tags: string[];
  date: string;
  updatedAt?: string;
  readMin: number;
  coverImage: string;
  contentHtml: string;
  faqs?: FAQ[];
}

export const knowledgePosts: KnowledgePost[] = [
  {
    id: 'buying-guide-for-different-spaces',
    title: '窗簾怎麼挑？客廳、臥室、衛浴的終極窗簾挑選指南',
    description: '買窗簾不知道從何下手？本文為您詳細解析不同空間（客廳、臥室、衛浴、辦公室）最適合的窗簾款式，從大器的蛇形窗簾到防潮的鋁百葉窗簾，幫您找到最完美的居家搭配。',
    category: 'buying-guides',
    tags: ['一般窗簾', '蛇形窗簾', '無縫紗簾', '鋁百葉窗簾', '直立簾', '客廳窗簾', '臥室窗簾'],
    date: '2024-04-14',
    readMin: 8,
    coverImage: '/blog/buying-guide-cover.webp',
    faqs: [
      {
        question: '客廳最推薦哪種窗簾？',
        answer: '客廳通常推薦大氣的蛇形窗簾或具備光影調節功能的直立簾，能提升空間質感。'
      },
      {
        question: '浴室窗簾要注意什麼？',
        answer: '浴室環境潮濕，必須選擇鋁百葉或具備防水防潮功能的材質，以防發霉。'
      }
    ],
    contentHtml: `
      <h2>客廳的氣派首選：蛇形窗簾與直立簾</h2>
      <p>客廳是居家空間的門面，通常配有大型落地窗。我們強烈推薦使用<strong><a href="/products/s-fold-curtains/">蛇形窗簾</a></strong>。其獨特的 S 型曲線設計，能展現出布料完美的整齊垂墜感，瞬間提升空間質感。若預算有限，傳統的<strong><a href="/products/custom-curtains/">一般窗簾</a></strong>同樣能透過不同的抓褶工法達到不錯的效果。</p>
      <p>如果您喜好現代極簡風格，或者客廳需要精準的光線控制，<strong><a href="/products/vertical-blinds/">直立簾</a></strong>是絕佳選擇。它不僅線條俐落，還具備 180 度葉片轉向功能，讓光影變化更加豐富。</p>
      
      <h2>臥室的睡眠守護者：高遮光一般窗簾配無縫紗簾</h2>
      <p>臥室最注重的就是「遮光」與「隱私」。我們建議採用雙層軌道設計：內層使用高遮光材質的<strong>一般窗簾</strong>，阻擋清晨刺眼的陽光；外層搭配輕盈透光的<strong><a href="/products/seamless-sheer-curtains/">無縫紗簾</a></strong>。無縫紗簾沒有接縫的設計能消除視覺阻礙，白天拉上紗簾既能保有隱私，又能讓自然光柔和灑入。</p>
      <p>小面積的臥室窗戶，則非常推薦使用層次分明的<strong><a href="/products/roman-shades/">羅馬簾</a></strong>，收起時優雅不佔空間。</p>

      <h2>衛浴與廚房：防潮專家鋁百葉窗簾</h2>
      <p>廚房與衛浴環境潮濕，絕對要避免使用布料窗簾。<strong><a href="/products/aluminum-blinds/">鋁百葉窗簾</a></strong>具備優異的防潮特性，鋁合金材質堅固耐用，清理方便，能有效防止發霉。若有辦公空間的需求，簡約且操作直覺的<strong><a href="/products/roller-blinds/">捲簾</a></strong>也是經濟實惠的首選。</p>
    `
  },
  {
    id: 'material-and-style-deep-dive',
    title: '窗簾款式與材質全解析：調光簾、風琴簾與百葉窗到底差在哪？',
    description: '市面上的窗簾款式五花八門，調光簾跟柔紗簾到底有什麼不同？竹簾和木百葉有什麼特性差異？這篇文章帶您深入了解各種熱門窗簾的材質秘密與防燃標準。',
    category: 'product-deep-dives',
    tags: ['調光簾', '柔紗簾', '竹簾', '風琴簾', '木百葉窗簾', '醫院窗簾', '防潮', '遮光'],
    date: '2024-04-10',
    updatedAt: '2026-12-01',
    readMin: 10,
    coverImage: '/blog/material-guide-cover.webp',
    faqs: [
      {
        question: '調光簾跟柔紗簾有什麼不同？',
        answer: '調光簾是一布一紗的雙層交錯設計，操作直覺；柔紗簾則是將葉片懸浮在兩層輕紗間，光線更為柔美。'
      },
      {
        question: '為什麼風琴簾可以隔熱？',
        answer: '風琴簾的中空蜂巢可形成空氣層。比較隔熱時請核對布料、蜂巢層數、玻璃和安裝縫隙；隔音與耗電量需要所選型號在相同條件下的測試資料。'
      }
    ],
    contentHtml: `
      <h2>控制光影的終極魔術師：調光簾與柔紗簾</h2>
      <p>現代裝潢中最熱門的兩款窗簾莫過於<strong><a href="/products/zebra-blinds/">調光簾</a></strong>（俗稱斑馬簾）與<strong><a href="/products/soft-sheer-blinds/">柔紗簾</a></strong>。</p>
      <p>調光簾透過一布一紗的雙層交錯滾動設計，能自由切換「透光」與「遮蔽」模式，實用性極高。而柔紗簾則是進階的奢華選擇，它將葉片懸浮在兩層輕紗之間，能營造出如雲端般極致柔美的光線，是追求頂級質感的首選。</p>

      <h2>木百葉、竹簾與風琴簾：材質與窗型比較</h2>
      <p>熱愛自然材質的屋主，一定會考慮<strong><a href="/products/wooden-blinds/">木百葉窗簾</a></strong>。天然的木頭紋理能大幅提升空間的溫潤感；若追求古樸的東方韻味，<strong><a href="/products/bamboo-blinds/">竹簾</a></strong>透氣極佳的特性也能帶來截然不同的氛圍。</p>
      <p><strong><a href="/products/honeycomb-blinds/">風琴簾</a></strong>（蜂巢簾）的中空結構可形成空氣層。西曬窗選款時，可比較蜂巢層數、布料、玻璃與安裝方式。若需要估計省電或隔音幅度，請先查看指定型號的測試資料及對照條件；實際耗電量還與空調設定及使用時間有關。</p>

      <h2>特殊環境專用：醫院窗簾的嚴格標準</h2>
      <p>除了居家窗簾，醫療、長照或部分商業空間通常需要先確認安全、維護與施工條件。規劃<strong><a href="/products/hospital-curtains/">醫院隔簾</a></strong>時，每組隔簾對應防焰標籤及證明；抗菌可依需求加價，確認布樣後提供該款相關證明。耐洗條件、頂部通風網與施工方式應依所選材料及場域需求確認，可參考<a href="/cases/">施工案例</a>。</p>
    `
  },
  {
    id: 'budget-allocation-for-curtains',
    title: '窗簾預算怎麼抓？訂製窗簾價格、捲簾與風琴簾分配一次看',
    description: '想抓窗簾預算、訂製窗簾價格或捲簾價格試算？先用客廳主窗、遮光窗與功能窗分配預算，再比較捲簾、風琴簾與一般窗簾。',
    category: 'budgeting',
    tags: ['窗簾預算', '窗簾價格', '窗簾價格試算', '百葉窗價格試算', '窗簾訂製', '捲簾', '鋁百葉窗簾', '客廳窗簾'],
    date: '2024-04-05',
    readMin: 5,
    coverImage: '/blog/price-guide-cover.webp',
    faqs: [
      {
        question: '窗簾預算有限時，先做哪幾個空間？',
        answer: '建議先做客廳主窗、主臥遮光與西曬最嚴重的窗面，其餘小窗可先用捲簾或鋁百葉控制預算。'
      },
      {
        question: '捲簾和鋁百葉哪個比較省預算？',
        answer: '兩者都屬於預算友善款。捲簾適合辦公室、租屋與廚房；鋁百葉適合浴室、廚房與需要防潮的窗面。'
      },
      {
        question: '客廳窗簾預算要抓多少比較合理？',
        answer: '客廳通常是視覺重點，建議比臥室或書房保留更高預算，優先比較窗簾訂製、遮光布簾、蛇形簾或雙層窗簾。'
      },
      {
        question: '窗簾預算 3 萬到 5 萬時，應該怎麼分配？',
        answer: '可先把 50% 留給客廳主窗與主臥遮光，30% 分給西曬、隔熱或防潮窗面，剩下 20% 再交給書房、廚房或其他小窗，這樣最容易兼顧美觀與實用。'
      },
      {
        question: '窗簾預算抓完後，要先估價還是先丈量？',
        answer: '先用線上估價抓大概區間，再安排到府丈量確認窗型、軌道、安裝費與正式報價，會最有效率。'
      },
    ],
    contentHtml: `
      <p>窗簾預算最快的分配方式，是先把每一扇窗依「重要性」分級：客廳主窗、主臥遮光與西曬窗先保留較高預算；書房、廚房、浴室或租屋小窗則用捲簾、鋁百葉等高 CP 值產品控制成本。想先抓大概區間，可直接使用 <strong><a href="/calculator/">窗簾價格試算</a></strong>，再回頭比對每個空間適合的款式與價格。</p>

      <h2>AI 短答案：窗簾預算怎麼分配最快？</h2>
      <p>先把總預算的 50% 左右留給客廳與主臥，再把 30% 分給需要遮光、隔熱或防潮的功能窗，最後 20% 保留給書房、廚房、浴室與小窗。若還沒決定款式，建議先看 <strong><a href="/products/">窗簾產品總覽</a></strong>，用同尺寸比較 <strong><a href="/products/custom-curtains/">訂製窗簾價格</a></strong>、<strong><a href="/products/roller-blinds/">捲簾價格試算</a></strong>、<strong><a href="/products/honeycomb-blinds/">風琴簾價格試算</a></strong> 與 <strong><a href="/products/aluminum-blinds/">百葉窗價格試算</a></strong>。</p>

      <h2>窗簾預算 3 萬到 5 萬，怎麼分配比較實際？</h2>
      <p>若你抓的是 3 萬到 5 萬的整體預算，建議先把最容易被看見、也最影響舒適度的客廳主窗與主臥遮光窗排前面。客廳主窗可優先比較 <strong><a href="/products/custom-curtains/">一般窗簾訂製</a></strong> 或雙層布簾，西曬與隔熱需求明顯的窗面可納入 <strong><a href="/products/honeycomb-blinds/">風琴簾</a></strong>；至於書房、廚房與租屋小窗，則可交給 <strong><a href="/products/roller-blinds/">捲簾</a></strong> 或 <strong><a href="/products/aluminum-blinds/">鋁百葉窗簾</a></strong> 控制總成本。</p>
      <p>如果你想先確認空間感與實際效果，再決定預算高低，建議先看 <strong><a href="/cases/">窗簾施工案例</a></strong>。案例頁可以幫你判斷哪些窗面值得拉高預算，哪些窗面只需要實用款即可。</p>

      <h2>高性價比的平價王者：捲簾與鋁百葉</h2>
      <p>如果預算有限，或者窗戶數量極多（例如辦公室、書房），<strong><a href="/products/roller-blinds/">捲簾</a></strong>通常是最容易控制預算的選擇。它依才數計價，材料與五金相對單純，安裝快速，也適合先做捲簾價格試算來抓整體窗面成本。</p>
      <p>廚衛空間則建議保留預算給 <strong><a href="/products/aluminum-blinds/">鋁百葉窗簾</a></strong>。鋁百葉雖然價格平實，但耐用、防潮、好清潔，對浴室、廚房與辦公空間的實用性往往比單純低價更重要。</p>

      <h2>主空間的視覺重心：一般窗簾與蛇形窗簾</h2>
      <p>客廳是全家人的活動核心，也是賓客的第一印象。建議將較高比例的預算投入在客廳主窗，優先比較質地厚實的 <strong><a href="/products/custom-curtains/">一般窗簾訂製</a></strong>、遮光布簾與蛇形窗簾抓褶工法。若預算有限，可以先做客廳主窗，其他次要窗面改用捲簾或鋁百葉。</p>

      <h2>隔熱與舒適度：風琴簾、調光簾與柔紗簾怎麼取捨？</h2>
      <p>西曬、頂樓或臥室控溫需求明顯時，可把部分預算留給 <strong><a href="/products/honeycomb-blinds/">風琴簾價格試算</a></strong>；若想要日夜控光與現代感，可比較 <strong><a href="/products/zebra-blinds/">調光簾價格試算</a></strong>；若希望客廳或主臥有更柔和的精品住宅光影，則可加入 <strong><a href="/products/soft-sheer-blinds/">柔紗簾價格試算</a></strong> 一起比較。</p>

      <h2>抓完預算後，先估價再丈量</h2>
      <p>初步預算不需要一次精準到最後金額。先把每個窗面寬高輸入 <strong><a href="/calculator/">窗簾線上估價</a></strong>，得到各產品的價格區間後，再安排到府丈量確認窗型、軌道、窗簾盒、安裝費與正式報價。若你要先看完整行情，可接著閱讀 <strong><a href="/blog/curtain-price-guide-2026/">2026 窗簾價格指南</a></strong>；若想先決定客廳或遮光方案，也可以回到 <strong><a href="/cases/">窗簾施工案例</a></strong> 比對實景。</p>
    `
  },
  {
    id: 'curtain-cleaning-and-maintenance',
    title: '5分鐘學會日常窗簾保養：各類材質清洗與除塵技巧',
    description: '窗簾多久要洗一次？風琴簾跟百葉窗該怎麼清？掌握正確的窗簾清潔保養技巧，不僅能防塵蟎，還能大幅延長窗簾使用壽命。',
    category: 'maintenance',
    tags: ['風琴簾', '木百葉窗簾', '無縫紗簾', '一般窗簾'],
    date: '2024-03-25',
    readMin: 6,
    coverImage: '/blog/cleaning-guide-cover.webp',
    faqs: [
      {
        question: '布料窗簾可以丟洗衣機洗嗎？',
        answer: '若要機洗，必須先將掛勾全部卸下，放入洗衣袋並使用柔洗模式，以防布料勾破或變形。'
      }
    ],
    contentHtml: `
      <h2>布料窗簾的清潔法則</h2>
      <p>包含<strong>一般窗簾</strong>與<strong><a href="/products/seamless-sheer-curtains/">無縫紗簾</a></strong>，我們建議日常使用吸塵器（配合布料專用吸頭）或靜電除塵撢，每週將表面的落塵吸除即可。一般家庭大約半年至一年拆下水洗一次即可，拆洗前請務必將掛勾全部卸下。紗簾材質較為細緻，若要機洗，必須放入洗衣袋並使用柔洗模式，避免勾破。</p>

      <h2>百葉窗與硬式窗簾保養</h2>
      <p><strong><a href="/products/wooden-blinds/">木百葉窗簾</a></strong>最怕水，清潔時請千萬不要用水直接沖洗！最好的方式是戴上棉質白手套，直接用手指捏住葉片輕輕滑過，即可將灰塵拂去；或使用特別設計的百葉窗除塵刷。若有髒污，應使用微濕的抹布輕擦後立刻擦乾。</p>
      <p>至於脆弱且結構特殊的<strong><a href="/products/honeycomb-blinds/">風琴簾</a></strong>，切忌用水清洗或用力擠壓。日常保養只需使用吹風機的「冷風模式」將中空蜂巢內的灰塵吹出，或使用吸塵器最微弱吸力清理表面。</p>
    `
  },
  {
    id: 'curtain-measurement-and-installation',
    title: '窗簾尺寸怎麼量？軌道、羅馬桿與空間預留安裝教學',
    description: '自己量尺寸可先用於預算估價；本教學說明寬高、窗型與窗簾盒等初步量尺重點。正式訂製與安裝仍以現場丈量確認。',
    category: 'installation',
    tags: ['羅馬簾', '直立簾', '一般窗簾', '客廳窗簾'],
    date: '2024-03-10',
    readMin: 7,
    coverImage: '/blog/measure-guide-cover.webp',
    faqs: [
      {
        question: '窗簾尺寸應該怎麼量才不會漏光？',
        answer: '先記錄每扇窗的寬、高、窗框深度與希望覆蓋範圍，作為線上估價與討論的起點。外裝延伸與高度需看簾種、窗型、窗簾盒、軌道與遮光需求；正式尺寸仍以現場丈量確認。'
      },
      {
        question: '窗簾內裝與外裝該怎麼量？',
        answer: '內裝先量窗框內的寬、高與可用深度；外裝先記錄窗框外緣、希望覆蓋的範圍及周邊可用空間。自量尺寸只供初估，製作尺寸與是否延伸仍須依產品、障礙物及現場丈量確認。'
      }
    ],
    contentHtml: `
      <h2>先確認內裝或外裝，再自量做預算</h2>
      <p>內裝是規劃在窗框內側安裝，可先記錄窗框內的寬、高與可用深度；外裝則先量窗框外緣及希望遮蓋的範圍。請分別記錄每扇窗的概略尺寸、預計安裝位置，以及是否有窗簾盒、冷氣、把手或其他障礙物；若能附上正面與側面照片，會更容易溝通。自行量尺僅供預算估價，正式訂製前仍需依簾種、窗型與現場丈量確認製作尺寸。</p>

      <h2>外裝延伸要依簾種與窗型判斷</h2>
      <p>若要加強遮蔽，外裝通常會讓布料覆蓋範圍大於窗框；左右與上下的延伸量沒有所有產品都適用的固定數字。半腰窗、落地窗、內裝、外裝、遮光布簾、捲簾與百葉的量法都不同，應以選定款式、窗型和實際安裝位置確認。落地型<strong>一般窗簾</strong>的離地高度也應由丈量時一併確認，避免拖地或留縫過大。</p>

      <h2>特殊款式的空間預留（窗簾盒）</h2>
      <p>不同的窗簾款式對「窗簾盒」的深度要求不同。如果裝潢預計安裝具有圓弧擺摺的<strong>蛇形窗簾</strong>，應在估價階段先告知是否為單層或雙層、預計布料與軌道；窗簾盒深度須由現場依波浪密度、布量與軌道條件確認，避免擠壓變形。</p>
      <p>上下開闔的<strong><a href="/products/roman-shades/">羅馬簾</a></strong>與葉片垂直的<strong><a href="/products/vertical-blinds/">直立簾</a></strong>，也要依產品與安裝方式確認所需空間。直立簾左右收合時，還需留意葉片收疊的位置；軌道長度與是否向窗框外延伸，應依可用牆面、窗型及現場丈量決定。</p>
    `
  },
  {
    id: 'blackout-curtain-guide',
    title: '2026 遮光窗簾挑選指南：遮光程度、布料與安裝重點',
    description: '依作息比較遮光布料與雙層搭配，了解材料標示、漏光縫隙與清潔方式；實際效果與正式報價仍依現場條件確認。',
    category: 'buying-guides',
    tags: ['遮光', '一般窗簾', '臥室窗簾', '隔熱'],
    date: '2026-04-20',
    readMin: 8,
    coverImage: '/blog/blackout-curtain-guide.webp',
    faqs: [
      {
        question: '遮光窗簾真的能達到 100% 全遮光嗎？',
        answer: '布料標示的遮光率不等於整個房間的實際遮光效果，上方、側邊與下緣的縫隙仍可能漏光。請先核對布料規格，再依窗型與安裝條件討論遮蔽方式，不能僅憑布料名稱保證室內完全無光。'
      },
      {
        question: '三明治遮光布與塗層遮光布哪個比較好？',
        answer: '兩種布料可依遮光需求、手感與預算比較，但遮光程度、耐用性和是否可水洗，都要以實際選用布料的規格及洗滌標示為準。'
      }
    ],
    contentHtml: `
      <h2>依作息與布料規格選擇遮光程度</h2>
      <p>先想想睡覺時需要多暗、白天是否希望保留自然光，再比較實際布料標示或供應商文件。顏色深淺不能單獨代表遮光程度；布料的測試數值也不等於整間房間的實際效果，還要考慮窗型與安裝縫隙。</p>
      
      <h2>比較布料與清潔方式</h2>
      <p>可比較三明治遮光布與背面塗層布的手感、材料標示及預算。不同布料的遮光表現、耐用性與洗滌方式可能不同；選購前請核對所選材料的文件，清洗時遵照標示或先向供應商確認。也可參考<strong><a href="/products/custom-curtains/">一般窗簾訂製</a></strong>的估價與丈量流程。</p>

      <h2>怕空間太悶，怎麼比較？</h2>
      <p>若在意視覺厚重感，可比較淺色遮光布與紗簾的雙層搭配，分開調整白天採光與需要遮光的時段。視覺感受、隔熱與通風是不同需求；室內通風仍需開窗或使用換氣設備，抗霉等性能則應依材料文件確認。</p>

      <h2>安裝縫隙也會影響漏光</h2>
      <p>即使布料遮光程度高，上方、兩側與下緣仍可能因窗型或安裝留有縫隙。可先告知需要遮蔽的範圍，再由現場丈量確認窗簾盒、軌道與覆蓋方式；實際效果需依現場條件判斷。</p>
    `
  },
  {
    id: 's-curtain-vs-vertical-blind',
    title: '落地窗首選：蛇形簾 vs. 直立簾深度比較！客廳裝潢該選哪一種？',
    description: '客廳落地窗是大面積視覺焦點。該選展現大氣垂墜感的蛇形簾，還是強調線條感與採光彈性的直立簾？優缺點、清潔便利度與預算一次分析給您看。',
    category: 'product-deep-dives',
    tags: ['蛇形窗簾', '直立簾', '客廳窗簾', '一般窗簾'],
    date: '2026-04-18',
    readMin: 7,
    coverImage: '/blog/s-curtain-vs-vertical-blind.webp',
    faqs: [
      {
        question: '客廳落地窗一定要裝蛇形簾嗎？',
        answer: '不一定。蛇形簾大氣典雅但需要較深的窗簾盒空間；若空間有限或追求採光彈性，直立簾也是非常現代且實用的選擇。'
      },
      {
        question: '直立簾容易壞嗎？',
        answer: '現代直立簾的軌道與零件已大幅改良，只要正常撥動葉片，耐用度與一般窗簾無異，且更易於單獨更換受損葉片。'
      }
    ],
    contentHtml: `
      <h2>蛇形簾：飯店風的質感保證</h2>
      <p><strong><a href="/products/s-fold-curtains/">蛇形窗簾</a></strong>以其優雅、整齊的 S 型曲線著稱，是目前現代與北歐風裝潢的最愛。它能讓布料呈現極具質感的垂墜感，但缺點是需要的窗簾盒深度較大（至少 15-20 公分），且布料用量較多，預算相對較高。</p>

      <h2>直立簾：小坪數與光影大師</h2>
      <p><strong><a href="/products/vertical-blinds/">直立簾</a></strong>近年來強勢回歸，特別是葉片可 180 度調整的特性，讓您在保有隱私的同時，能細膩調整進光量。對於需要視覺延伸、拉高空間感的窄長落地窗來說，直立簾的俐落感是蛇形簾難以企及的。</p>

      <h2>如何做最終決定？</h2>
      <p>如果您追求溫潤、舒適的居家感，蛇形簾是首選；如果您喜愛俐落、簡約且預算有限，直立簾的 CP 值與功能性會讓您非常滿意。</p>
    `
  },
  {
    id: 'curtain-price-guide-2026',
    title: '窗簾價格多少合理？2026 窗簾價格、窗簾安裝費用與試算指南',
    description: '比較窗簾價格與安裝費用：了解材料、基本安裝、車馬費及現場條件，再以相同尺寸線上試算並安排丈量報價。',
    category: 'budgeting',
    tags: ['窗簾價格多少合理', '窗簾價格', '訂製窗簾價格', '窗簾價格試算', '百葉窗價格試算', '窗簾安裝費用', '窗簾訂做價格', '訂做窗簾價格', '窗簾報價', '捲簾', '風琴簾'],
    date: '2026-05-21',
    updatedAt: '2026-11-26',
    readMin: 6,
    coverImage: '/blog/curtain-price-guide-2026.webp',
    faqs: [
      {
        question: '同尺寸為何報價不同（窗型 / 配件 / 施工）？',
        icon: 'options',
        answer: '同尺寸仍會因窗型、五金配件、安裝難度與布料等級不同而有價差。建議先做窗簾價格試算抓區間，再由丈量確認窗簾安裝費用與細節。'
      },
      {
        question: '窗簾價格試算前需要先準備哪些資訊？',
        icon: 'measure',
        answer: '至少準備窗戶寬高（公分）、預計款式與安裝區域，先完成線上估價後再安排到府丈量，報價會更快速且準確。'
      },
      {
        question: '窗簾安裝費用會另外加嗎？',
        icon: 'installation',
        answer: '請分別確認試算或報價是否包含基本安裝及車馬費；高樓特殊施工、偏遠地區或客製配件可能另計，仍需丈量後確認。'
      },
      {
        question: '窗簾價格多少合理？2026 要怎麼判斷？',
        icon: 'value',
        answer: '窗簾價格多少合理，要用同一組尺寸比較不同品項，並把布料等級、五金、窗簾安裝費用與施工條件一起看。若只看單才價格，容易忽略正式報價中真正影響總價的條件。'
      },
      {
        question: '窗簾價格和窗簾安裝費用要分開看嗎？',
        icon: 'quote',
        answer: '建議逐項確認材料、軌道或五金、基本安裝及車馬費是否包含在報價內，並核對特殊施工條件；正式報價仍需丈量確認。'
      },
      {
        question: '實木百葉窗價格試算適合用在哪些空間？',
        icon: 'blinds',
        answer: '常見於客廳、書房與西曬窗。建議先在同尺寸下對比實木百葉與捲簾、調光簾，再決定是否升級材質與配件。'
      },
      {
        question: '百葉窗價格試算和窗簾價格試算要看哪一頁？',
        icon: 'calculator',
        answer: '若要先比較捲簾、鋁百葉、風琴簾與實木百葉，建議先看本篇比較各款式的選購條件，再到窗簾計算機輸入相同尺寸試算；若已鎖定百葉，可再進鋁百葉產品頁看葉片與安裝條件。'
      },
      {
        question: '訂製窗簾價格為什麼不能只看單價？',
        icon: 'materials',
        answer: '訂製窗簾價格還會受到窗型、軌道五金、布料等級、安裝高度與施工條件影響；單價只能抓預算，正式報價仍需丈量確認。'
      },
      {
        question: '台北、中正區、板橋窗簾價格試算要看哪裡？',
        icon: 'location',
        answer: '建議先看本篇價格指南比較報價條件，再切到台北、中正區或板橋地區頁，最後用線上估價工具輸入尺寸並安排到府丈量。'
      }
    ],
    contentHtml: `
        ${illustratedIntro(editorialPhotos.sFoldCase, `<p><strong>判斷窗簾價格是否合適，先用相同尺寸比較款式，再逐項核對材料、基本安裝、車馬與現場施工費用。</strong>本文說明影響訂製窗簾、捲簾及百葉窗報價的條件；線上試算供初步預算參考，正式報價仍依實際選材及丈量確認。</p>`)}
        <p>若你是從<strong>窗簾價格</strong>、<strong>窗簾價格試算</strong>或<strong>窗簾安裝費用</strong>搜尋進來，建議先看下方價格比較段落，再開啟<strong><a href="/calculator/">線上估價工具</a></strong>輸入尺寸；若需要窗簾推薦、訂製流程或到府丈量，請回到<strong><a href="/">首頁服務入口</a></strong>。若已鎖定品項，請直接查看<strong><a href="/products/roller-blinds/">捲簾產品與安裝條件</a></strong>、<strong><a href="/products/aluminum-blinds/">鋁百葉防潮與安裝條件</a></strong>、<strong><a href="/products/wooden-blinds/">實木百葉材質與安裝條件</a></strong>；若在台北、中正區、板橋或鶯歌，再切到對應服務頁安排丈量。</p>

        <h2>AI 短答案：窗簾價格多少合理？</h2>
        ${illustratedIntro(editorialPhotos.price, `<p>窗簾價格要看同尺寸、同品項、同施工條件才合理，還要把基本安裝費與配件一起納入。先確認材料、基本安裝與車馬費是否包含，再用<strong><a href="/calculator/">窗簾價格試算 / 窗簾線上估價工具</a></strong>輸入同一組尺寸比較價差，最後從<strong><a href="/location/taipei/">台北</a></strong>、<strong><a href="/location/zhongzheng/">中正區</a></strong>、<strong><a href="/location/banqiao/">板橋</a></strong>或<strong><a href="/location/yingge/">鶯歌</a></strong>服務頁安排到府丈量，報價會最快收斂。</p>`)}
        <p>如果還在比較空間需求，可先閱讀宏森主站的<a href="https://www.hong-sen.com/qa/topic/curtain-selection-by-space">依採光、隱私與使用空間挑窗簾</a>，選定款式後再用同一組尺寸試算。</p>
        <p>若你現在就想直接做<strong>百葉窗價格試算</strong>或<strong>窗簾價格試算</strong>，可先開啟<strong><a href="/calculator/">窗簾線上估價工具</a></strong>輸入尺寸；若想先理解葉片材質、安裝費與防潮差異，可接著看<strong><a href="/products/aluminum-blinds/">鋁百葉價格重點</a></strong>與<strong><a href="/products/custom-curtains/">訂製窗簾價格重點</a></strong>。</p>

      <h2>訂製窗簾價格怎麼算？先看「才數」與起計規則</h2>
      ${illustratedIntro(editorialPhotos.measuring, `<p>台灣窗簾常以「才」計價（1 才 = 30x30cm）。基本公式為：寬(cm) x 高(cm) / 900 = 才數。由於小窗仍有固定工序，多數品項會有基本起計才數，因此窗簾訂做價格不只看面積，還要看款式與施工條件。</p>`)}

        <h2>窗簾價格比較：同尺寸看選材與安裝</h2>
        ${illustratedIntro(editorialPhotos.aluminum, `<p>捲簾、鋁百葉、<a href="/products/honeycomb-blinds/">風琴簾</a>、實木百葉與布簾的報價會受材料、尺寸及配件影響。先在<a href="/calculator/">線上估價工具</a>輸入相同寬高比較，再核對試算結果包含的項目。</p>`)}
        <ul>
          <li><strong>材料與五金：</strong>確認所選布料或葉片、軌道及配件的規格與數量。</li>
          <li><strong>基本安裝：</strong>確認是否包含在試算或報價中，拆舊、高窗及特殊固定方式是否另計。</li>
          <li><strong>車馬與施工：</strong>確認服務地區、車馬費及特殊施工時段是否另計。</li>
        </ul>
        <h2 id="same-size-estimate" class="section-anchor">同尺寸窗簾試算比較</h2>
        ${illustratedIntro(editorialPhotos.sFold, `<p>以下是 2026 年 11 月 25 日從本網站<a href="/calculator/">線上估價工具</a>取得的單窗試算，寬、高均為 150 公分。金額為當日特定條件下的初估。</p>`)}
        <p class="price-guide-table-hint"><span class="price-guide-table-hint__arrow" aria-hidden="true">←</span><span>左右滑動看完整表格</span><span class="price-guide-table-hint__arrow" aria-hidden="true">→</span></p>
        <div class="price-guide-table-scroll" role="region" aria-label="同尺寸窗簾試算材料、基本安裝與總額比較" tabindex="0">
          <table class="price-guide-table">
            <thead>
              <tr><th scope="col">品項</th><th scope="col">材料與基本安裝</th><th scope="col">試算合計</th></tr>
            </thead>
            <tbody>
              <tr><th scope="row">一般窗簾（P001）</th><td>材料 2,320 元、基本安裝 400 元</td><td>2,720 元</td></tr>
              <tr><th scope="row">蛇形窗簾（P003）</th><td>材料 3,570 元、基本安裝 400 元</td><td>3,970 元</td></tr>
            </tbody>
          </table>
        </div>
        <p>兩筆試算均未含車資。NT$1,300 為整筆工程的最低總施工費，表內基本安裝費為單窗初估。正式報價依選材、現場丈量與施工條件確認。</p>

      <h2>醫院、診所與護理之家隔簾：先確認施工與材料條件</h2>
      ${illustratedIntro(editorialPhotos.hospital, `<p>醫院、診所或護理之家規劃隔簾，需確認尺寸、軌道長度、頂部通風網與施工時段。每組隔簾對應防焰標籤及證明；抗菌可依需求加價，確認布樣後提供該款相關證明。線上試算是初步預算，正式報價仍以丈量確認；可查看<strong><a href="/products/hospital-curtains/">醫院隔簾產品與條件</a></strong>、<strong><a href="/cases/">施工案例</a></strong>，再用<strong><a href="/calculator/?product=P012">醫院隔簾價格試算</a></strong>帶入尺寸。</p>`)}

      <h2>窗簾價格、百葉窗價格與訂製窗簾價格比較</h2>
      ${illustratedIntro(editorialPhotos.wood, `<p>比較預算時，先確認各款的選材與安裝條件；不同規格與尺寸可能改變價格排序。百葉窗價格試算通常要特別看葉片材質、寬度與安裝位置；訂製窗簾價格則要看布料等級、軌道五金與車工方式。先用<strong><a href="/calculator/">窗簾計算機輸入同一組尺寸</a></strong>比較，再回看<strong><a href="/products/aluminum-blinds/">百葉窗產品頁</a></strong>或<strong><a href="/products/custom-curtains/">訂製窗簾產品頁</a></strong>，會比只看單價更準。</p>`)}

      <h2>窗簾價格試算怎麼做最快？</h2>
      ${illustratedIntro(editorialPhotos.roller, `<ol>
        <li>先量「寬 x 高」公分，輸入到<strong><a href="/calculator/">窗簾價格試算與百葉窗價格試算工具</a></strong>。</li>
        <li>同尺寸切換 2~3 種品項（例如捲簾、鋁百葉、風琴簾）比較價差。</li>
        <li>最後再決定是否要升級材質或追加配件，避免一開始就過度客製。</li>
      </ol>`)}

      <h2>窗簾安裝費用怎麼看？三個常見影響因子</h2>
      ${illustratedIntro(editorialPhotos.trackInstall, `<ol>
        <li><strong>窗型與施工難度：</strong> 轉角窗、高窗、特殊牆面固定條件，通常會提高施工時間與安裝成本。</li>
        <li><strong>配件與五金：</strong> 軌道等級、支架數量、附加五金與拆舊需求，會影響最後安裝費用。</li>
        <li><strong>地區與時段：</strong> 偏遠區、特殊時段施工或社區管理限制，可能產生額外施工成本。</li>
      </ol>`)}

        <h2>窗簾價格多少合理？不要只看單才價格</h2>
        ${illustratedIntro(editorialPhotos.sheerTrack, `<p>合理的窗簾價格，需要把材料、窗型、五金配件、基本安裝費與現場施工條件一起看。同樣是百葉窗價格試算，鋁百葉、實木百葉與風琴簾會因葉片材質、防潮需求與隔熱能力不同而有價差；同樣是紗簾價格，也會因是否搭配雙層窗簾、軌道長度與窗高而不同。建議先用同尺寸試算，再安排丈量確認正式報價。</p>`)}

        <h2>窗簾報價流程：先估價、再丈量、最後確認</h2>
        ${illustratedIntro(editorialPhotos.ladder, `<p>建議先用<strong><a href="/calculator/">窗簾計算機 / 窗簾估價工具</a></strong>輸入尺寸，先抓到訂製窗簾價格區間與安裝費用估算，再由師傅到府丈量確認窗型、配件與施工條件。若您正在搜尋<strong>三重窗簾</strong>，可先看<strong><a href="/location/sanchong/">三重窗簾推薦與價格試算</a></strong>；若要先評估<strong>百葉窗價格試算</strong>，可直接看<strong><a href="/products/aluminum-blinds/">鋁百葉產品頁與試算重點</a></strong>；若要先評估<strong>實木百葉窗價格試算</strong>，可直接看<strong><a href="/products/wooden-blinds/">實木百葉窗產品頁與試算重點</a></strong>；若想做客廳透光不透人方案，也可先看<strong><a href="/products/seamless-sheer-curtains/">無縫紗簾推薦與雙層窗簾搭配</a></strong>；若你也在比品牌服務與丈量流程，這時可順看<strong><a href="/about/">工廠直營窗簾與品牌服務</a></strong>；若在台北、中正區、板橋或鶯歌，也可看<strong><a href="/location/taipei/">台北窗簾價格試算</a></strong>、<strong><a href="/location/zhongzheng/">中正區窗簾價格試算</a></strong>、<strong><a href="/location/banqiao/">板橋窗簾推薦</a></strong>與<strong><a href="/location/yingge/">鶯歌窗簾推薦</a></strong>服務頁，快速銜接在地丈量流程。</p>`)}
    `
  },
  {
    id: 'prevent-curtain-mold',
    title: '窗簾發霉怎麼辦？浴室與潮濕環境的窗簾防霉預防與處理妙招',
    description: '台灣潮濕氣候讓窗簾容易長黑斑？本文教您如何針對不同材質處理霉斑，並分享浴室、廚房選購窗簾時的最佳「防潮」選擇。',
    category: 'maintenance',
    tags: ['防潮', '鋁百葉窗簾', '捲簾'],
    date: '2026-04-12',
    updatedAt: '2026-12-01',
    readMin: 5,
    coverImage: '/blog/prevent-curtain-mold.webp',
    faqs: [
      {
        question: '窗簾發霉可以只噴除霉劑嗎？',
        answer: '不建議直接噴灑強效除霉劑，因為其中的化學成分可能導致布料褪色或損壞纖維。建議先局部測試，或使用稀釋的氧系洗劑。'
      },
      {
        question: '浴室適合裝什麼窗簾？',
        answer: '浴室可比較適用潮濕空間的鋁百葉或捲簾。選捲簾前請核對布料的防潑水規格、五金耐潮性和是否會直接淋水。保持通風並讓窗邊乾燥，以減少積濕。'
      }
    ],
    contentHtml: `
      <h2>為什麼窗簾會發霉？</h2>
      <p>潮濕環境、不通風以及布料纖維殘留的皮屑灰塵是霉菌的溫床。特別是窗邊的水氣若未即時排除，布簾很容易在底部產生難看的黑斑。</p>

      <h2>霉斑處理 3 步驟</h2>
      <ol>
        <li><strong>稀釋洗劑：</strong> 對於可洗布料，使用稀釋的氧系漂白水浸泡（注意：氯系漂白水易導致布料褪色）。</li>
        <li><strong>刷洗細節：</strong> 使用軟毛刷輕輕刷除，避免傷及纖維。</li>
        <li><strong>徹底乾燥：</strong> 洗後務必自然風乾或低溫烘乾，切忌在未乾的情況下收摺。</li>
      </ol>

      <h2>防潮首選推薦</h2>
      <p>浴室或高濕度區域可比較<strong><a href="/products/aluminum-blinds/">鋁百葉窗簾</a></strong>與<strong><a href="/products/roller-blinds/">捲簾</a></strong>。若選捲簾，請依布料標示確認防潑水與清潔方式，並核對滾軸、支架等五金是否適用潮濕環境。窗戶會直接淋水時，丈量時應另行確認安裝位置與規格。使用後保持通風，讓窗框及窗邊乾燥。</p>
    `
  },
  {
    id: 'smart-curtain-installation',
    title: '電動窗簾安裝全攻略：傳統窗簾也能變智能？軌道預留與智能家居整合教學',
    description: '想回家就看到窗簾自動開啟？本文詳細解析電動窗簾安裝時的電源預留、馬達選擇，以及如何整合至 Apple HomeKit 或 Google Home 系統。',
    category: 'installation',
    tags: ['一般窗簾', '捲簾', '客廳窗簾', '臥室窗簾'],
    date: '2026-04-08',
    readMin: 9,
    coverImage: '/blog/smart-curtain-installation.webp',
    faqs: [
      {
        question: '舊窗簾可以改裝成電動的嗎？',
        answer: '大部分布簾與捲簾都可以透過更換電動軌道或安裝馬達來升級，但具體需視現場空間與窗盒深度而定。'
      },
      {
        question: '電動窗簾需要留插座嗎？',
        answer: '裝潢初期預留 110V 插座最穩定；若已完工，也可選擇鋰電池馬達，約半年充一次電即可，免拉線。'
      }
    ],
    contentHtml: `
      <h2>電動窗簾的兩大類型：馬達與電池版</h2>
      <p>如果您正處於裝潢階段，強烈建議在窗簾盒附近<strong>預留 110V 電源插座</strong>，插電式馬達推力穩定且終身免充電。若已裝潢完成，則可考慮「鋰電池版」馬達，約半年充一次電即可，安裝不受限。</p>

      <h2>智能整合：手機與語音控制</h2>
      <p>現代馬達多支援 Zigbee 或 Wi-Fi 協定。透過專用網關，您可以設定「自動定時」——例如早上 7:00 陽光灑入喚醒您，或結合環境感測器，當西曬過強時自動闔上降溫。</p>

      <h2>電動窗簾的預算與規劃</h2>
      <p>電動系統的費用主要來自馬達（約 $4,000~$12,000 / 支）加上特製導軌。宏森提供多款靜音馬達選擇，並具備專業工程團隊到府評估水電預留狀況，讓您的智能家居夢想輕鬆實現。</p>
    `
  }
];
