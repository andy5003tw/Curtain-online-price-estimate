export type EditorialPhoto = {
  src: string;
  alt: string;
};

export const editorialPhotos = {
  sFoldCase: { src: '/editorial-thumbnails/sanchong-s-fold.webp', alt: '三重施工案例的深色蛇形簾呈現連續波浪摺' },
  bedroom: { src: '/editorial-thumbnails/bedroom-drapes.webp', alt: '臥室床邊的深色布簾沿落地窗垂下' },
  honeycomb: { src: '/editorial-thumbnails/honeycomb-window.webp', alt: '淺色風琴簾放下時遮住部分窗面' },
  kitchen: { src: '/editorial-thumbnails/kitchen-aluminum.webp', alt: '廚房流理台前的窗戶搭配淺色鋁百葉' },
  roman: { src: '/editorial-thumbnails/small-roman-blind.webp', alt: '小窗上的羅馬簾向上收折，露出下方窗面' },
  layered: { src: '/editorial-thumbnails/living-room-layered.webp', alt: '客廳落地窗以深色布簾搭配淺色紗簾' },
  sheer: { src: '/editorial-thumbnails/sheer-daylight.webp', alt: '窗邊的白色紗簾讓日光透入室內' },
  zebra: { src: '/editorial-thumbnails/zebra-living-room.webp', alt: '窗前的調光簾可見深淺交錯的橫條' },
  measuring: { src: '/editorial-thumbnails/measuring-tools.webp', alt: '窗邊桌面上放著捲尺與多款布樣' },
  price: { src: '/editorial-thumbnails/price-guide-roller.webp', alt: '沙發後方的窗面分幅裝設深色捲簾' },
  aluminum: { src: '/editorial-thumbnails/aluminum-slats.webp', alt: '轉角窗的鋁百葉由一片片水平葉片組成' },
  sFold: { src: '/editorial-thumbnails/folded-curtain-detail.webp', alt: '沙發後方的蛇形簾垂墜出規律摺線' },
  hospital: { src: '/editorial-thumbnails/hospital-partition.webp', alt: '醫療空間使用隔簾分隔床位' },
  wood: { src: '/editorial-thumbnails/wooden-slats.webp', alt: '深色木百葉與窗邊座椅' },
  roller: { src: '/editorial-thumbnails/roller-blinds.webp', alt: '並排的兩扇窗各自安裝一幅捲簾' },
  trackInstall: { src: '/editorial-thumbnails/installing-track.webp', alt: '施工人員站在梯上處理窗戶上方的安裝位置' },
  sheerTrack: { src: '/editorial-thumbnails/sheer-track-detail.webp', alt: '白色紗簾上方的軌道與布料摺線近景' },
  ladder: { src: '/editorial-thumbnails/installation-ladder.webp', alt: '多面窗戶旁放置施工用梯與工具' },
} satisfies Record<string, EditorialPhoto>;
