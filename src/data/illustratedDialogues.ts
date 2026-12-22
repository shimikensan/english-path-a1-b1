export type DialogueCategoryId = 'all' | 'daily' | 'lifestyle' | 'travel' | 'work_school';

export type CharacterAvatarPreset =
  | 'emma_hat'
  | 'mia_cat'
  | 'tom_glasses'
  | 'anna_bow'
  | 'david_cap'
  | 'lina_scarf'
  | 'kevin_headphones'
  | 'sophie_flower'
  | 'barista_ben'
  | 'chef_claire'
  | 'doctor_minh'
  | 'pilot_nam'
  | 'officer_huy'
  | 'business_lan'
  | 'student_bao'
  | 'traveler_ivy';

export interface DialogueHighlightPhrase {
  phrase: string;
  ipa: string;
  meaningVi: string;
  noteVi?: string;
}

export interface IllustratedDialogueLine {
  id: string;
  speaker: 'left' | 'right';
  en: string;
  vi: string;
  highlightPhrases?: string[];
  accentEmoji?: 'heart' | 'smile' | 'star' | 'coffee' | 'plane' | 'sparkles' | 'check' | 'wave' | 'sun' | 'thumbsup';
}

export interface DialogueCharacterMeta {
  name: string;
  roleVi: string;
  avatar: CharacterAvatarPreset;
  nameColor: string;
  accentBg: string;
}

export interface IllustratedDialogueTopic {
  id: string;
  category: Exclude<DialogueCategoryId, 'all'>;
  categoryLabelVi: string;
  titleEn: string;
  titleVi: string;
  level: 'A1' | 'A2' | 'B1' | 'B2';
  descriptionVi: string;
  sceneTheme: 'blush' | 'peach' | 'sky' | 'mint' | 'lavender' | 'butter';
  leftChar: DialogueCharacterMeta;
  rightChar: DialogueCharacterMeta;
  lines: IllustratedDialogueLine[];
  highlights: DialogueHighlightPhrase[];
}

export const DIALOGUE_CATEGORIES: { id: DialogueCategoryId; labelVi: string }[] = [
  { id: 'all', labelVi: 'Tất cả (16)' },
  { id: 'daily', labelVi: 'Đời sống hàng ngày (4)' },
  { id: 'lifestyle', labelVi: 'Ẩm thực, Mua sắm & Sức khỏe (4)' },
  { id: 'travel', labelVi: 'Du lịch & Di chuyển (4)' },
  { id: 'work_school', labelVi: 'Học đường & Công việc (4)' },
];

export const ILLUSTRATED_DIALOGUES: IllustratedDialogueTopic[] = [
  // ===================== 1. ĐỜI SỐNG HÀNG NGÀY =====================
  {
    id: 'dlg_best_friends',
    category: 'daily',
    categoryLabelVi: 'Đời sống hàng ngày',
    titleEn: 'BEST FRIENDS CHAT',
    titleVi: 'Bạn thân tâm sự',
    level: 'A1',
    descriptionVi: 'Mẫu hội thoại hỏi thăm tự nhiên và bày tỏ sự trân trọng giữa hai người bạn thân.',
    sceneTheme: 'blush',
    leftChar: {
      name: 'EMMA',
      roleVi: 'Bạn thân (trái)',
      avatar: 'emma_hat',
      nameColor: '#D96B1F',
      accentBg: '#FEF3D6',
    },
    rightChar: {
      name: 'MIA',
      roleVi: 'Bạn thân (phải)',
      avatar: 'mia_cat',
      nameColor: '#5B3E78',
      accentBg: '#ECE5F7',
    },
    lines: [
      {
        id: 'bf_1',
        speaker: 'left',
        en: "Hi Mia! How's it going?",
        vi: 'Chào Mia! Dạo này cậu thế nào rồi?',
        highlightPhrases: ["How's it going?"],
        accentEmoji: 'wave',
      },
      {
        id: 'bf_2',
        speaker: 'right',
        en: "Hi Emma! I'm doing well, thanks. How about you?",
        vi: 'Chào Emma! Tớ ổn, cảm ơn cậu. Còn cậu thì sao?',
      },
      {
        id: 'bf_3',
        speaker: 'left',
        en: "I'm good too, thanks. Hey, I wanted to tell you that you're like a sister to me. I really value our friendship.",
        vi: 'Tớ cũng ổn, cảm ơn nhé. Này, tớ muốn nói rằng cậu như chị em gái của tớ vậy. Tớ thật sự trân trọng tình bạn của tụi mình.',
        highlightPhrases: ['like a sister to me', 'value our friendship'],
        accentEmoji: 'heart',
      },
      {
        id: 'bf_4',
        speaker: 'right',
        en: "Aw, thanks, Emma! That means a lot. You're like a sister to me too. I don't know what I'd do without you.",
        vi: 'Ôi, cảm ơn Emma nhé! Câu đó có ý nghĩa lắm luôn. Cậu cũng như chị em gái của tớ vậy. Tớ không biết thiếu cậu sẽ ra sao nữa.',
        highlightPhrases: ['That means a lot', 'like a sister to me'],
        accentEmoji: 'smile',
      },
    ],
    highlights: [
      {
        phrase: "How's it going?",
        ipa: '/haʊz ɪt ˈɡəʊɪŋ/',
        meaningVi: 'Dạo này thế nào? (thân mật hơn How are you?)',
      },
      {
        phrase: 'like a sister to me',
        ipa: '/laɪk ə ˈsɪstər tuː miː/',
        meaningVi: 'như chị em gái ruột của tớ (rất thân thiết)',
      },
      {
        phrase: 'value our friendship',
        ipa: '/ˈvæljuː ˈaʊər ˈfrendʃɪp/',
        meaningVi: 'trân trọng tình bạn của chúng ta',
      },
      {
        phrase: 'That means a lot',
        ipa: '/ðæt miːnz ə lɒt/',
        meaningVi: 'Điều đó thật sự rất ý nghĩa với tôi',
      },
    ],
  },
  {
    id: 'dlg_intro',
    category: 'daily',
    categoryLabelVi: 'Đời sống hàng ngày',
    titleEn: 'NICE TO MEET YOU!',
    titleVi: 'Giới thiệu bản thân & Quê quán',
    level: 'A1',
    descriptionVi: 'Chào hỏi, hỏi tên, quê quán và công việc khi mới làm quen với một người bạn mới.',
    sceneTheme: 'sky',
    leftChar: {
      name: 'TOM',
      roleVi: 'Bạn mới (trái)',
      avatar: 'tom_glasses',
      nameColor: '#1E5FA6',
      accentBg: '#E6F2FE',
    },
    rightChar: {
      name: 'ANNA',
      roleVi: 'Bạn mới (phải)',
      avatar: 'anna_bow',
      nameColor: '#B8456A',
      accentBg: '#FCEAF0',
    },
    lines: [
      {
        id: 'in_1',
        speaker: 'left',
        en: "Hi there! I'm Tom. I don't think we've met before.",
        vi: 'Chào bạn! Mình là Tom. Hình như chúng ta chưa gặp nhau trước đây nhỉ.',
        highlightPhrases: ["we've met before"],
        accentEmoji: 'wave',
      },
      {
        id: 'in_2',
        speaker: 'right',
        en: "Nice to meet you, Tom! I'm Anna. Where are you from?",
        vi: 'Rất vui được gặp bạn, Tom! Mình là Anna. Bạn đến từ đâu vậy?',
        highlightPhrases: ['Nice to meet you', 'Where are you from?'],
      },
      {
        id: 'in_3',
        speaker: 'left',
        en: "I'm originally from Da Nang, but I live in Hanoi now. What do you do for a living?",
        vi: 'Mình quê gốc ở Đà Nẵng nhưng hiện sống ở Hà Nội. Bạn đang làm công việc gì thế?',
        highlightPhrases: ['originally from', 'for a living'],
      },
      {
        id: 'in_4',
        speaker: 'right',
        en: "I work as a graphic designer. It's great talking to you—let's keep in touch!",
        vi: 'Mình làm thiết kế đồ họa. Rất vui khi trò chuyện với bạn—mình giữ liên lạc nhé!',
        highlightPhrases: ['keep in touch'],
        accentEmoji: 'sparkles',
      },
    ],
    highlights: [
      { phrase: 'Nice to meet you', ipa: '/naɪs tuː miːt juː/', meaningVi: 'Rất vui được gặp bạn' },
      { phrase: 'originally from', ipa: '/əˈrɪdʒənəli frɒm/', meaningVi: 'quê gốc ở / xuất thân từ' },
      { phrase: 'for a living', ipa: '/fɔːr ə ˈlɪvɪŋ/', meaningVi: 'để kiếm sống (hỏi nghề nghiệp)' },
      { phrase: 'keep in touch', ipa: '/kiːp ɪn tʌtʃ/', meaningVi: 'giữ liên lạc với nhau' },
    ],
  },
  {
    id: 'dlg_family',
    category: 'daily',
    categoryLabelVi: 'Đời sống hàng ngày',
    titleEn: 'FAMILY WEEKEND',
    titleVi: 'Gia đình & Cuối tuần sum họp',
    level: 'A2',
    descriptionVi: 'Chia sẻ về các thành viên trong gia đình và hoạt động sum họp cuối tuần ấm áp.',
    sceneTheme: 'butter',
    leftChar: {
      name: 'LINA',
      roleVi: 'Đồng nghiệp',
      avatar: 'lina_scarf',
      nameColor: '#C2591D',
      accentBg: '#FEF4DC',
    },
    rightChar: {
      name: 'DAVID',
      roleVi: 'Đồng nghiệp',
      avatar: 'david_cap',
      nameColor: '#2E6B5E',
      accentBg: '#E3F4EE',
    },
    lines: [
      {
        id: 'fm_1',
        speaker: 'left',
        en: 'Do you have any plans for the weekend, David?',
        vi: 'Cuối tuần này bạn có kế hoạch gì chưa, David?',
        highlightPhrases: ['plans for the weekend'],
      },
      {
        id: 'fm_2',
        speaker: 'right',
        en: "Yes! I'm heading home to spend quality time with my parents and younger sister.",
        vi: 'Có chứ! Mình về quê để dành thời gian chất lượng bên bố mẹ và em gái.',
        highlightPhrases: ['spend quality time'],
        accentEmoji: 'sun',
      },
      {
        id: 'fm_3',
        speaker: 'left',
        en: 'That sounds lovely! Does your family have a weekend tradition?',
        vi: 'Nghe ấm áp quá! Gia đình bạn có thói quen nào vào cuối tuần không?',
      },
      {
        id: 'fm_4',
        speaker: 'right',
        en: 'We always cook together on Sunday evening. Nothing beats homemade food with family!',
        vi: 'Nhà mình luôn cùng nhau nấu ăn tối Chủ nhật. Không gì sánh bằng cơm nhà bên gia đình!',
        highlightPhrases: ['Nothing beats'],
        accentEmoji: 'heart',
      },
    ],
    highlights: [
      { phrase: 'plans for the weekend', ipa: '/plænz fɔːr ðə ˈwiːkend/', meaningVi: 'kế hoạch cho cuối tuần' },
      { phrase: 'spend quality time', ipa: '/spend ˈkwɒləti taɪm/', meaningVi: 'dành thời gian trọn vẹn, gắn kết' },
      { phrase: 'Nothing beats', ipa: '/ˈnʌθɪŋ biːts/', meaningVi: 'Không gì tuyệt vời bằng / sánh bằng' },
    ],
  },
  {
    id: 'dlg_hobbies',
    category: 'daily',
    categoryLabelVi: 'Đời sống hàng ngày',
    titleEn: 'HOBBIES & MOVIES',
    titleVi: 'Sở thích & Phim ảnh',
    level: 'A2',
    descriptionVi: 'Nói về sở thích cá nhân khi rảnh rỗi và rủ nhau đi xem bộ phim mới ra rạp.',
    sceneTheme: 'lavender',
    leftChar: {
      name: 'KEVIN',
      roleVi: 'Bạn học',
      avatar: 'kevin_headphones',
      nameColor: '#5B3E96',
      accentBg: '#EFEAFE',
    },
    rightChar: {
      name: 'SOPHIE',
      roleVi: 'Bạn học',
      avatar: 'sophie_flower',
      nameColor: '#C4537A',
      accentBg: '#FDEBF1',
    },
    lines: [
      {
        id: 'hb_1',
        speaker: 'left',
        en: 'What do you usually do to unwind after a long week?',
        vi: 'Bạn thường làm gì để thư giãn sau một tuần dài vậy?',
        highlightPhrases: ['unwind'],
      },
      {
        id: 'hb_2',
        speaker: 'right',
        en: "I'm really into sci-fi movies and listening to podcasts while sketching.",
        vi: 'Mình mê phim khoa học viễn tưởng và nghe podcast trong lúc vẽ phác thảo.',
        highlightPhrases: ["I'm really into"],
        accentEmoji: 'sparkles',
      },
      {
        id: 'hb_3',
        speaker: 'left',
        en: 'No way! A new sci-fi movie just came out. Are you up for watching it tonight?',
        vi: 'Thật hả! Vừa có phim viễn tưởng mới ra rạp đó. Tối nay bạn có muốn đi xem không?',
        highlightPhrases: ['Are you up for'],
      },
      {
        id: 'hb_4',
        speaker: 'right',
        en: "Count me in! I'll grab the popcorn if you book the seats.",
        vi: 'Cho mình đi với! Mình mua bỏng ngô, còn bạn đặt vé nhé.',
        highlightPhrases: ['Count me in!'],
        accentEmoji: 'thumbsup',
      },
    ],
    highlights: [
      { phrase: 'unwind', ipa: '/ˌʌnˈwaɪnd/', meaningVi: 'thư giãn, xả hơi sau giờ làm/học' },
      { phrase: "I'm really into", ipa: '/aɪm ˈrɪəli ˈɪntuː/', meaningVi: 'Tôi rất thích / đam mê điều gì' },
      { phrase: 'Are you up for', ipa: '/ɑːr juː ʌp fɔːr/', meaningVi: 'Bạn có hứng thú làm... không?' },
      { phrase: 'Count me in!', ipa: '/kaʊnt miː ɪn/', meaningVi: 'Cho tôi tham gia với!' },
    ],
  },

  // ===================== 2. ẨM THỰC, MUA SẮM & SỨC KHỎE =====================
  {
    id: 'dlg_coffee_shop',
    category: 'lifestyle',
    categoryLabelVi: 'Ẩm thực, Mua sắm & Sức khỏe',
    titleEn: 'AT THE COFFEE SHOP',
    titleVi: 'Gọi đồ uống ở quán cà phê',
    level: 'A1',
    descriptionVi: 'Tự tin gọi nước, chọn kích cỡ, mức đá đường và mang đi hay dùng tại chỗ.',
    sceneTheme: 'peach',
    leftChar: {
      name: 'BEN',
      roleVi: 'Nhân viên pha chế',
      avatar: 'barista_ben',
      nameColor: '#9C4B1A',
      accentBg: '#FDECD8',
    },
    rightChar: {
      name: 'EMMA',
      roleVi: 'Khách hàng',
      avatar: 'emma_hat',
      nameColor: '#5B3E78',
      accentBg: '#F1EAF8',
    },
    lines: [
      {
        id: 'cf_1',
        speaker: 'left',
        en: 'Good morning! What can I get started for you today?',
        vi: 'Chào buổi sáng! Hôm nay mình có thể pha gì cho bạn nhỉ?',
        highlightPhrases: ['What can I get started for you'],
        accentEmoji: 'coffee',
      },
      {
        id: 'cf_2',
        speaker: 'right',
        en: 'Could I have an iced latte with less sugar, please?',
        vi: 'Cho mình một ly latte đá ít đường nhé!',
        highlightPhrases: ['Could I have', 'with less sugar'],
      },
      {
        id: 'cf_3',
        speaker: 'left',
        en: 'Sure thing! Is that for here or to go?',
        vi: 'Được ngay ạ! Bạn dùng tại quán hay mang đi vậy?',
        highlightPhrases: ['for here or to go'],
      },
      {
        id: 'cf_4',
        speaker: 'right',
        en: "To go, please. Oh, and I'd also like a butter croissant. Keep the change!",
        vi: 'Mang đi nhé. À cho mình thêm một bánh sừng bò bơ nữa. Bạn giữ tiền thừa nhé!',
        highlightPhrases: ['Keep the change'],
        accentEmoji: 'smile',
      },
    ],
    highlights: [
      { phrase: 'Could I have', ipa: '/kʊd aɪ hæv/', meaningVi: 'Cho tôi gọi / lấy... (lịch sự)' },
      { phrase: 'for here or to go', ipa: '/fɔːr hɪər ɔːr tuː ɡəʊ/', meaningVi: 'dùng tại chỗ hay mang đi' },
      { phrase: 'with less sugar', ipa: '/wɪð les ˈʃʊɡər/', meaningVi: 'ít đường' },
      { phrase: 'Keep the change', ipa: '/kiːp ðə tʃeɪndʒ/', meaningVi: 'Cứ giữ tiền thừa nhé (tiền tip)' },
    ],
  },
  {
    id: 'dlg_restaurant',
    category: 'lifestyle',
    categoryLabelVi: 'Ẩm thực, Mua sắm & Sức khỏe',
    titleEn: 'ORDERING DINNER',
    titleVi: 'Ăn tối tại nhà hàng',
    level: 'A2',
    descriptionVi: 'Xin gợi ý món ngon, gọi món chính và yêu cầu thanh toán lịch sự.',
    sceneTheme: 'butter',
    leftChar: {
      name: 'CLAIRE',
      roleVi: 'Phục vụ / Đầu bếp',
      avatar: 'chef_claire',
      nameColor: '#B84B27',
      accentBg: '#FEF1E2',
    },
    rightChar: {
      name: 'TOM',
      roleVi: 'Thực khách',
      avatar: 'tom_glasses',
      nameColor: '#2B5B84',
      accentBg: '#E6F1FC',
    },
    lines: [
      {
        id: 'rs_1',
        speaker: 'left',
        en: 'Are you ready to order, or do you need a few more minutes?',
        vi: 'Bạn đã sẵn sàng gọi món chưa, hay cần thêm vài phút nữa?',
        highlightPhrases: ['ready to order'],
      },
      {
        id: 'rs_2',
        speaker: 'right',
        en: "Almost ready! What's your house special tonight?",
        vi: 'Gần xong rồi ạ! Tối nay món đặc trưng của quán là gì thế?',
        highlightPhrases: ['house special'],
      },
      {
        id: 'rs_3',
        speaker: 'left',
        en: 'Our grilled salmon with lemon butter is super popular—and gluten-free.',
        vi: 'Món cá hồi nướng sốt bơ chanh rất được ưa chuộng và không chứa gluten ạ.',
      },
      {
        id: 'rs_4',
        speaker: 'right',
        en: "That sounds delicious, I'll go with that. Could we have the bill later by card?",
        vi: 'Nghe ngon quá, cho mình gọi món đó nhé. Lát nữa mình thanh toán thẻ được không?',
        highlightPhrases: ["I'll go with that", 'have the bill'],
        accentEmoji: 'check',
      },
    ],
    highlights: [
      { phrase: 'ready to order', ipa: '/ˈredi tuː ˈɔːrdər/', meaningVi: 'sẵn sàng gọi món' },
      { phrase: 'house special', ipa: '/haʊs ˈspeʃl/', meaningVi: 'món đặc trưng của nhà hàng' },
      { phrase: "I'll go with that", ipa: '/aɪl ɡəʊ wɪð ðæt/', meaningVi: 'Tôi chọn món đó nhé' },
      { phrase: 'have the bill', ipa: '/hæv ðə bɪl/', meaningVi: 'xin hóa đơn thanh toán' },
    ],
  },
  {
    id: 'dlg_shopping',
    category: 'lifestyle',
    categoryLabelVi: 'Ẩm thực, Mua sắm & Sức khỏe',
    titleEn: 'SHOPPING & DISCOUNTS',
    titleVi: 'Mua sắm, Thử đồ & Giảm giá',
    level: 'A2',
    descriptionVi: 'Hỏi kích cỡ quần áo, vị trí phòng thử đồ và hỏi ưu đãi giảm giá.',
    sceneTheme: 'blush',
    leftChar: {
      name: 'ANNA',
      roleVi: 'Nhân viên cửa hàng',
      avatar: 'anna_bow',
      nameColor: '#B54067',
      accentBg: '#FDECF2',
    },
    rightChar: {
      name: 'LINA',
      roleVi: 'Khách mua sắm',
      avatar: 'lina_scarf',
      nameColor: '#69418B',
      accentBg: '#EFE9F9',
    },
    lines: [
      {
        id: 'sh_1',
        speaker: 'left',
        en: 'Welcome! Just let me know if you need a different size or color.',
        vi: 'Chào mừng bạn! Cứ báo mình nếu cần cỡ hoặc màu khác nhé.',
      },
      {
        id: 'sh_2',
        speaker: 'right',
        en: 'Do you have this jacket in medium? Where is the fitting room?',
        vi: 'Bên bạn có áo khoác này cỡ M không? Phòng thử đồ ở đâu vậy?',
        highlightPhrases: ['in medium', 'fitting room'],
      },
      {
        id: 'sh_3',
        speaker: 'left',
        en: 'Yes, right here! And good news—it is twenty percent off today.',
        vi: 'Có ngay đây ạ! Tin vui là hôm nay mẫu này đang giảm giá 20%.',
        highlightPhrases: ['twenty percent off'],
        accentEmoji: 'sparkles',
      },
      {
        id: 'sh_4',
        speaker: 'right',
        en: "What a bargain! I'll try it on right now.",
        vi: 'Hời quá trời! Mình sẽ mặc thử ngay đây.',
        highlightPhrases: ['What a bargain!', 'try it on'],
        accentEmoji: 'star',
      },
    ],
    highlights: [
      { phrase: 'fitting room', ipa: '/ˈfɪtɪŋ ruːm/', meaningVi: 'phòng thử đồ' },
      { phrase: 'twenty percent off', ipa: '/ˈtwenti pərˈsent ɒf/', meaningVi: 'giảm giá 20%' },
      { phrase: 'What a bargain!', ipa: '/wɒt ə ˈbɑːrɡɪn/', meaningVi: 'Món này hời quá / rẻ quá!' },
      { phrase: 'try it on', ipa: '/traɪ ɪt ɒn/', meaningVi: 'mặc thử (quần áo, giày dép)' },
    ],
  },
  {
    id: 'dlg_doctor',
    category: 'lifestyle',
    categoryLabelVi: 'Ẩm thực, Mua sắm & Sức khỏe',
    titleEn: "AT THE DOCTOR'S",
    titleVi: 'Khám sức khỏe & Mô tả triệu chứng',
    level: 'B1',
    descriptionVi: 'Nói rõ triệu chứng bệnh và hiểu chỉ dẫn nghỉ ngơi, uống thuốc của bác sĩ.',
    sceneTheme: 'mint',
    leftChar: {
      name: 'DR. MINH',
      roleVi: 'Bác sĩ',
      avatar: 'doctor_minh',
      nameColor: '#1E6B5C',
      accentBg: '#E1F5EE',
    },
    rightChar: {
      name: 'LAN',
      roleVi: 'Bệnh nhân',
      avatar: 'business_lan',
      nameColor: '#5B457A',
      accentBg: '#EEEAF8',
    },
    lines: [
      {
        id: 'dc_1',
        speaker: 'left',
        en: 'Good afternoon. What seems to be the trouble today?',
        vi: 'Chào bạn. Hôm nay bạn cảm thấy khó chịu ở đâu vậy?',
        highlightPhrases: ['What seems to be the trouble'],
      },
      {
        id: 'dc_2',
        speaker: 'right',
        en: "I've had a sore throat and a mild fever for two days. I feel completely worn out.",
        vi: 'Em bị đau họng và sốt nhẹ hai ngày nay. Người mệt rã rời luôn ạ.',
        highlightPhrases: ['sore throat', 'worn out'],
      },
      {
        id: 'dc_3',
        speaker: 'left',
        en: "It looks like a seasonal cold. I'll write you a prescription—take it twice a day after meals.",
        vi: 'Có vẻ là cảm theo mùa thôi. Bác sĩ kê đơn cho bạn—uống ngày 2 lần sau bữa ăn nhé.',
        highlightPhrases: ['write you a prescription'],
      },
      {
        id: 'dc_4',
        speaker: 'right',
        en: 'Thank you, Doctor. I will drink plenty of water and get some rest.',
        vi: 'Cảm ơn bác sĩ ạ. Em sẽ uống nhiều nước và nghỉ ngơi đầy đủ.',
        highlightPhrases: ['get some rest'],
        accentEmoji: 'check',
      },
    ],
    highlights: [
      { phrase: 'sore throat', ipa: '/sɔːr θrəʊt/', meaningVi: 'bị đau / rát họng' },
      { phrase: 'worn out', ipa: '/wɔːrn aʊt/', meaningVi: 'mệt mỏi kiệt sức' },
      { phrase: 'write you a prescription', ipa: '/raɪt juː ə prɪˈskrɪpʃn/', meaningVi: 'kê đơn thuốc cho bạn' },
      { phrase: 'get some rest', ipa: '/ɡet sʌm rest/', meaningVi: 'nghỉ ngơi một chút' },
    ],
  },

  // ===================== 3. DU LỊCH & DI CHUYỂN =====================
  {
    id: 'dlg_directions',
    category: 'travel',
    categoryLabelVi: 'Du lịch & Di chuyển',
    titleEn: 'ASKING FOR DIRECTIONS',
    titleVi: 'Hỏi đường trong thành phố',
    level: 'A1',
    descriptionVi: 'Hỏi đường lịch sự và nghe hiểu chỉ dẫn rẽ trái, đi thẳng, mốc vị trí.',
    sceneTheme: 'sky',
    leftChar: {
      name: 'IVY',
      roleVi: 'Khách du lịch',
      avatar: 'traveler_ivy',
      nameColor: '#2160A0',
      accentBg: '#E6F2FD',
    },
    rightChar: {
      name: 'BAO',
      roleVi: 'Người địa phương',
      avatar: 'student_bao',
      nameColor: '#B85A1A',
      accentBg: '#FDF0DF',
    },
    lines: [
      {
        id: 'dr_1',
        speaker: 'left',
        en: 'Excuse me, could you tell me how to get to the nearest subway station?',
        vi: 'Xin lỗi, bạn có thể chỉ mình đường đến ga tàu điện ngầm gần nhất không?',
        highlightPhrases: ['how to get to'],
      },
      {
        id: 'dr_2',
        speaker: 'right',
        en: "Sure! Go straight ahead for two blocks, then turn left at the traffic lights.",
        vi: 'Được chứ! Bạn đi thẳng qua hai dãy phố rồi rẽ trái ở đèn giao thông nhé.',
        highlightPhrases: ['Go straight ahead', 'turn left'],
      },
      {
        id: 'dr_3',
        speaker: 'left',
        en: 'Is it within walking distance from here?',
        vi: 'Từ đây đi bộ tới đó có gần không bạn?',
        highlightPhrases: ['within walking distance'],
      },
      {
        id: 'dr_4',
        speaker: 'right',
        en: "Definitely—about five minutes. You can't miss it, it's right next to the bakery!",
        vi: 'Chắc chắn rồi—tầm 5 phút thôi. Bạn không thể bỏ lỡ đâu, nó nằm ngay cạnh tiệm bánh!',
        highlightPhrases: ["You can't miss it"],
        accentEmoji: 'thumbsup',
      },
    ],
    highlights: [
      { phrase: 'how to get to', ipa: '/haʊ tuː ɡet tuː/', meaningVi: 'làm thế nào để đi đến...' },
      { phrase: 'Go straight ahead', ipa: '/ɡəʊ streɪt əˈhed/', meaningVi: 'Đi thẳng về phía trước' },
      { phrase: 'within walking distance', ipa: '/wɪˈðɪn ˈwɔːkɪŋ ˈdɪstəns/', meaningVi: 'gần, đi bộ tới được' },
      { phrase: "You can't miss it", ipa: '/juː kɑːnt mɪs ɪt/', meaningVi: 'Rất dễ thấy, bạn không thể đi lạc được' },
    ],
  },
  {
    id: 'dlg_airport',
    category: 'travel',
    categoryLabelVi: 'Du lịch & Di chuyển',
    titleEn: 'AIRPORT CHECK-IN',
    titleVi: 'Làm thủ tục sân bay',
    level: 'A2',
    descriptionVi: 'Mẫu hội thoại quen thuộc của phi công & hành khách khi làm thủ tục bay.',
    sceneTheme: 'sky',
    leftChar: {
      name: 'CAPT. NAM',
      roleVi: 'Nhân viên / Phi công',
      avatar: 'pilot_nam',
      nameColor: '#194985',
      accentBg: '#E4EFFC',
    },
    rightChar: {
      name: 'MIA',
      roleVi: 'Hành khách',
      avatar: 'mia_cat',
      nameColor: '#69408A',
      accentBg: '#EFE9F8',
    },
    lines: [
      {
        id: 'ap_1',
        speaker: 'left',
        en: 'Good morning! May I see your passport and booking confirmation?',
        vi: 'Chào buổi sáng! Cho tôi xem hộ chiếu và mã xác nhận đặt vé của bạn nhé?',
        highlightPhrases: ['booking confirmation'],
        accentEmoji: 'plane',
      },
      {
        id: 'ap_2',
        speaker: 'right',
        en: 'Here you go. Could I please get a window seat if available?',
        vi: 'Của bạn đây. Nếu còn chỗ, cho mình xin ghế cạnh cửa sổ được không?',
        highlightPhrases: ['window seat'],
      },
      {
        id: 'ap_3',
        speaker: 'left',
        en: "No problem! Place your suitcase on the scale. Here's your boarding pass—Gate 12.",
        vi: 'Được ngay ạ! Bạn đặt vali lên cân nhé. Thẻ lên máy bay của bạn đây—Cửa số 12.',
        highlightPhrases: ['boarding pass'],
      },
      {
        id: 'ap_4',
        speaker: 'right',
        en: 'Thanks so much! When does boarding begin?',
        vi: 'Cảm ơn nhiều ạ! Mấy giờ thì bắt đầu lên máy bay vậy?',
        highlightPhrases: ['boarding begin'],
        accentEmoji: 'star',
      },
    ],
    highlights: [
      { phrase: 'booking confirmation', ipa: '/ˈbʊkɪŋ ˌkɒnfərˈmeɪʃn/', meaningVi: 'xác nhận đặt vé máy bay' },
      { phrase: 'window seat', ipa: '/ˈwɪndəʊ siːt/', meaningVi: 'ghế ngồi cạnh cửa sổ' },
      { phrase: 'boarding pass', ipa: '/ˈbɔːrdɪŋ pɑːs/', meaningVi: 'thẻ lên máy bay' },
    ],
  },
  {
    id: 'dlg_hotel',
    category: 'travel',
    categoryLabelVi: 'Du lịch & Di chuyển',
    titleEn: 'HOTEL CHECK-IN',
    titleVi: 'Nhận phòng tại khách sạn',
    level: 'A2',
    descriptionVi: 'Làm thủ tục check-in, hỏi giờ ăn sáng và mật khẩu Wi-Fi phòng.',
    sceneTheme: 'lavender',
    leftChar: {
      name: 'SOPHIE',
      roleVi: 'Lễ tân khách sạn',
      avatar: 'sophie_flower',
      nameColor: '#69408A',
      accentBg: '#EFE9F8',
    },
    rightChar: {
      name: 'DAVID',
      roleVi: 'Khách lưu trú',
      avatar: 'david_cap',
      nameColor: '#C25B1A',
      accentBg: '#FEF0DC',
    },
    lines: [
      {
        id: 'ht_1',
        speaker: 'left',
        en: 'Welcome to Skyview Hotel! Do you have a reservation under your name?',
        vi: 'Chào mừng đến Khách sạn Skyview! Bạn đã đặt phòng trước theo tên mình chưa ạ?',
        highlightPhrases: ['have a reservation'],
      },
      {
        id: 'ht_2',
        speaker: 'right',
        en: 'Yes, for two nights under David Nguyen. Is breakfast included?',
        vi: 'Rồi ạ, 2 đêm dưới tên David Nguyen. Giá phòng đã bao gồm bữa sáng chưa bạn?',
        highlightPhrases: ['Is breakfast included?'],
      },
      {
        id: 'ht_3',
        speaker: 'left',
        en: 'Yes! Breakfast runs from 6:30 to 10 AM on the third floor. Here is your key card.',
        vi: 'Dạ rồi! Bữa sáng phục vụ từ 6h30 đến 10h ở tầng 3. Thẻ phòng của bạn đây ạ.',
        highlightPhrases: ['key card'],
      },
      {
        id: 'ht_4',
        speaker: 'right',
        en: 'Awesome, could you also remind me of the Wi-Fi password? Thank you!',
        vi: 'Tuyệt quá, cho mình hỏi thêm mật khẩu Wi-Fi nhé! Cảm ơn bạn!',
        accentEmoji: 'smile',
      },
    ],
    highlights: [
      { phrase: 'have a reservation', ipa: '/hæv ə ˌrezərˈveɪʃn/', meaningVi: 'có đặt phòng/bàn trước' },
      { phrase: 'Is breakfast included?', ipa: '/ɪz ˈbrekfəst ɪnˈkluːdɪd/', meaningVi: 'Có bao gồm bữa sáng không?' },
      { phrase: 'key card', ipa: '/kiː kɑːrd/', meaningVi: 'thẻ từ mở cửa phòng khách sạn' },
    ],
  },
  {
    id: 'dlg_holiday',
    category: 'travel',
    categoryLabelVi: 'Du lịch & Di chuyển',
    titleEn: 'HOLIDAY TRIP PLANS',
    titleVi: 'Lên kế hoạch du lịch & Ngày lễ',
    level: 'B1',
    descriptionVi: 'Bàn bạc chọn điểm đến, thời tiết lý tưởng và lên lịch trình du lịch cùng bạn bè.',
    sceneTheme: 'peach',
    leftChar: {
      name: 'EMMA',
      roleVi: 'Người bạn',
      avatar: 'emma_hat',
      nameColor: '#D96B1F',
      accentBg: '#FEF3D6',
    },
    rightChar: {
      name: 'IVY',
      roleVi: 'Người bạn',
      avatar: 'traveler_ivy',
      nameColor: '#1F609B',
      accentBg: '#E6F2FD',
    },
    lines: [
      {
        id: 'hl_1',
        speaker: 'left',
        en: 'The long holiday is right around the corner! Any idea where we should go?',
        vi: 'Kỳ nghỉ dài sắp đến rồi! Cậu có ý tưởng tụi mình nên đi đâu chưa?',
        highlightPhrases: ['right around the corner'],
        accentEmoji: 'sun',
      },
      {
        id: 'hl_2',
        speaker: 'right',
        en: "I'm torn between Phu Quoc for the beach and Da Lat for cool weather.",
        vi: 'Tớ đang phân vân giữa Phú Quốc đi biển hay Đà Lạt tận hưởng khí trời mát mẻ.',
        highlightPhrases: ['torn between'],
      },
      {
        id: 'hl_3',
        speaker: 'left',
        en: "Let's check the weather forecast and book early before prices go up.",
        vi: 'Mình xem dự báo thời tiết rồi đặt sớm trước khi giá vé tăng nhé.',
        highlightPhrases: ['before prices go up'],
      },
      {
        id: 'hl_4',
        speaker: 'right',
        en: "Deal! I'll draft a simple itinerary tonight so we don't miss a single spot.",
        vi: 'Chốt luôn! Tối nay tớ soạn lịch trình gọn để tụi mình không bỏ sót điểm nào.',
        highlightPhrases: ['itinerary'],
        accentEmoji: 'sparkles',
      },
    ],
    highlights: [
      { phrase: 'right around the corner', ipa: '/raɪt əˈraʊnd ðə ˈkɔːrnər/', meaningVi: 'sắp đến rất gần rồi' },
      { phrase: 'torn between', ipa: '/tɔːrn bɪˈtwiːn/', meaningVi: 'phân vân giữa hai lựa chọn' },
      { phrase: 'itinerary', ipa: '/aɪˈtɪnərəri/', meaningVi: 'lịch trình chuyến đi chi tiết' },
    ],
  },

  // ===================== 4. HỌC ĐƯỜNG & CÔNG VIỆC =====================
  {
    id: 'dlg_school_team',
    category: 'work_school',
    categoryLabelVi: 'Học đường & Công việc',
    titleEn: 'SCHOOL TEAM PROJECT',
    titleVi: 'Thảo luận nhóm & Môn học yêu thích',
    level: 'A2',
    descriptionVi: 'Chia việc làm bài thuyết trình nhóm hiệu quả giữa hai bạn học.',
    sceneTheme: 'mint',
    leftChar: {
      name: 'BAO',
      roleVi: 'Thành viên nhóm',
      avatar: 'student_bao',
      nameColor: '#266B5B',
      accentBg: '#E4F5EE',
    },
    rightChar: {
      name: 'MIA',
      roleVi: 'Trưởng nhóm',
      avatar: 'mia_cat',
      nameColor: '#69408A',
      accentBg: '#EFE9F8',
    },
    lines: [
      {
        id: 'sc_1',
        speaker: 'left',
        en: 'Hey Mia, our English presentation is due this Friday. How should we divide the work?',
        vi: 'Chào Mia, bài thuyết trình tiếng Anh hạn vào thứ Sáu này rồi. Mình chia việc thế nào đây?',
        highlightPhrases: ['is due this Friday', 'divide the work'],
      },
      {
        id: 'sc_2',
        speaker: 'right',
        en: "Good call! I can design the slides if you're happy to handle the speaking outline.",
        vi: 'Hợp lý đấy! Mình làm slide nhé, còn bạn phụ trách dàn ý nói được không?',
        highlightPhrases: ['Good call!'],
      },
      {
        id: 'sc_3',
        speaker: 'left',
        en: "Works for me! Let's meet in the library tomorrow to run through it once.",
        vi: 'Nhất trí luôn! Mai gặp nhau ở thư viện để tập chạy thử một lượt nhé.',
        highlightPhrases: ['run through it'],
      },
      {
        id: 'sc_4',
        speaker: 'right',
        en: "Perfect! Together we're going to nail this presentation.",
        vi: 'Tuyệt vời! Phối hợp cùng nhau chắc chắn tụi mình sẽ làm xuất sắc.',
        highlightPhrases: ['nail this'],
        accentEmoji: 'star',
      },
    ],
    highlights: [
      { phrase: 'is due this Friday', ipa: '/ɪz djuː ðɪs ˈfraɪdeɪ/', meaningVi: 'đến hạn nộp vào thứ Sáu này' },
      { phrase: 'Good call!', ipa: '/ɡʊd kɔːl/', meaningVi: 'Ý hay đó / Quyết định hợp lý!' },
      { phrase: 'run through it', ipa: '/rʌn θruː ɪt/', meaningVi: 'tập dượt, rà soát lại từ đầu tới cuối' },
      { phrase: 'nail this', ipa: '/neɪl ðɪs/', meaningVi: 'làm thật xuất sắc, chinh phục ngon lành' },
    ],
  },
  {
    id: 'dlg_job_interview',
    category: 'work_school',
    categoryLabelVi: 'Học đường & Công việc',
    titleEn: 'JOB INTERVIEW',
    titleVi: 'Phỏng vấn xin việc ấn tượng',
    level: 'B1',
    descriptionVi: 'Câu hỏi phỏng vấn phổ biến về điểm mạnh và cách trả lời tự tin, chuyên nghiệp.',
    sceneTheme: 'lavender',
    leftChar: {
      name: 'MS. LAN',
      roleVi: 'Nhà tuyển dụng',
      avatar: 'business_lan',
      nameColor: '#483475',
      accentBg: '#ECE7F8',
    },
    rightChar: {
      name: 'KEVIN',
      roleVi: 'Ứng viên',
      avatar: 'kevin_headphones',
      nameColor: '#1F609B',
      accentBg: '#E6F1FC',
    },
    lines: [
      {
        id: 'ji_1',
        speaker: 'left',
        en: 'Thanks for coming in, Kevin. What would you say is your biggest strength?',
        vi: 'Cảm ơn Kevin đã đến phỏng vấn. Bạn nghĩ điểm mạnh lớn nhất của mình là gì?',
        highlightPhrases: ['biggest strength'],
      },
      {
        id: 'ji_2',
        speaker: 'right',
        en: 'I stay calm under pressure and communicate clearly with cross-functional teams.',
        vi: 'Em giữ được sự bình tĩnh dưới áp lực và giao tiếp rõ ràng với các bộ phận liên quan.',
        highlightPhrases: ['calm under pressure'],
      },
      {
        id: 'ji_3',
        speaker: 'left',
        en: 'That aligns well with this role. Do you have any questions for us?',
        vi: 'Điều đó rất phù hợp với vị trí này. Bạn có câu hỏi nào dành cho bên mình không?',
        highlightPhrases: ['aligns well with'],
      },
      {
        id: 'ji_4',
        speaker: 'right',
        en: 'Yes! What does success look like in the first ninety days of this position?',
        vi: 'Dạ có! Với vị trí này, thành công trong 90 ngày đầu sẽ được đánh giá ra sao ạ?',
        accentEmoji: 'check',
      },
    ],
    highlights: [
      { phrase: 'biggest strength', ipa: '/ˈbɪɡɪst streŋθ/', meaningVi: 'điểm mạnh lớn nhất' },
      { phrase: 'calm under pressure', ipa: '/kɑːm ˈʌndər ˈpreʃər/', meaningVi: 'bình tĩnh dưới áp lực công việc' },
      { phrase: 'aligns well with', ipa: '/əˈlaɪnz wel wɪð/', meaningVi: 'rất phù hợp / ăn khớp với' },
    ],
  },
  {
    id: 'dlg_office_meeting',
    category: 'work_school',
    categoryLabelVi: 'Học đường & Công việc',
    titleEn: 'TEAM STAND-UP MEETING',
    titleVi: 'Họp nhanh đầu ngày ở công sở',
    level: 'B1',
    descriptionVi: 'Cập nhật tiến độ dự án, nêu vướng mắc và chốt bước tiếp theo trong cuộc họp ngắn.',
    sceneTheme: 'butter',
    leftChar: {
      name: 'DAVID',
      roleVi: 'Quản lý dự án',
      avatar: 'david_cap',
      nameColor: '#A65B1A',
      accentBg: '#FEF2D8',
    },
    rightChar: {
      name: 'LINA',
      roleVi: 'Chuyên viên',
      avatar: 'lina_scarf',
      nameColor: '#3E5E7E',
      accentBg: '#E7F0FA',
    },
    lines: [
      {
        id: 'om_1',
        speaker: 'left',
        en: 'Morning team! Are we still on track for Friday’s product launch?',
        vi: 'Chào buổi sáng cả nhóm! Tiến độ ra mắt sản phẩm vào thứ Sáu vẫn ổn chứ?',
        highlightPhrases: ['on track'],
      },
      {
        id: 'om_2',
        speaker: 'right',
        en: "Almost! Design is wrapped up, but I need quick sign-off on the final copy.",
        vi: 'Gần xong rồi ạ! Thiết kế đã hoàn tất, chỉ cần anh duyệt nhanh phần nội dung cuối.',
        highlightPhrases: ['wrapped up', 'quick sign-off'],
      },
      {
        id: 'om_3',
        speaker: 'left',
        en: "I'll review it right after this call and loop in the marketing team.",
        vi: 'Anh sẽ xem ngay sau cuộc gọi này và thông tin thêm cho nhóm marketing.',
        highlightPhrases: ['loop in'],
      },
      {
        id: 'om_4',
        speaker: 'right',
        en: "Great, I'll keep you posted if any blockers come up.",
        vi: 'Vâng ạ, em sẽ cập nhật liên tục nếu phát sinh bất kỳ vướng mắc nào.',
        highlightPhrases: ['keep you posted'],
        accentEmoji: 'thumbsup',
      },
    ],
    highlights: [
      { phrase: 'on track', ipa: '/ɒn træk/', meaningVi: 'đúng tiến độ, đúng kế hoạch' },
      { phrase: 'wrapped up', ipa: '/ræpt ʌp/', meaningVi: 'đã hoàn tất, đóng gói xong' },
      { phrase: 'loop in', ipa: '/luːp ɪn/', meaningVi: 'đưa ai đó vào luồng thông tin/trao đổi' },
      { phrase: 'keep you posted', ipa: '/kiːp juː ˈpəʊstɪd/', meaningVi: 'liên tục cập nhật tình hình cho bạn' },
    ],
  },
  {
    id: 'dlg_vip_briefing',
    category: 'work_school',
    categoryLabelVi: 'Học đường & Công việc',
    titleEn: 'VIP ARRIVAL BRIEFING',
    titleVi: 'Phối hợp đón đoàn & Cảnh vệ',
    level: 'B2',
    descriptionVi: 'Tình huống thực tế ngắn gọn giữa sĩ quan cảnh vệ và đại diện lễ tân quốc tế.',
    sceneTheme: 'blush',
    leftChar: {
      name: 'OFFICER HUY',
      roleVi: 'Sĩ quan Cảnh vệ',
      avatar: 'officer_huy',
      nameColor: '#1E467A',
      accentBg: '#E4EEF9',
    },
    rightChar: {
      name: 'MS. LAN',
      roleVi: 'Lễ tân đối ngoại',
      avatar: 'business_lan',
      nameColor: '#B54067',
      accentBg: '#FDECF2',
    },
    lines: [
      {
        id: 'vp_1',
        speaker: 'left',
        en: 'Good afternoon. The sterile zone at Portico A is secure and ready for the motorcade.',
        vi: 'Chào chị. Khu vực an ninh sạch tại Cổng A đã được bảo đảm và sẵn sàng đón đoàn xe.',
        highlightPhrases: ['sterile zone', 'motorcade'],
        accentEmoji: 'check',
      },
      {
        id: 'vp_2',
        speaker: 'right',
        en: 'Thank you! The visiting head of state will arrive five minutes ahead of schedule.',
        vi: 'Cảm ơn anh! Nguyên thủ khách mời sẽ đến sớm hơn lịch trình 5 phút.',
        highlightPhrases: ['ahead of schedule'],
      },
      {
        id: 'vp_3',
        speaker: 'left',
        en: 'Copy that. Please keep authorized personnel behind the velvet rope during debussing.',
        vi: 'Đã rõ. Vui lòng hướng dẫn cán bộ được phép đứng sau dây ngăn khi yếu nhân xuống xe.',
        highlightPhrases: ['authorized personnel', 'debussing'],
      },
      {
        id: 'vp_4',
        speaker: 'right',
        en: 'Understood—everything is coordinated and running smoothly.',
        vi: 'Đã rõ ạ—mọi khâu đã phối hợp nhịp nhàng và vận hành suôn sẻ.',
        accentEmoji: 'sparkles',
      },
    ],
    highlights: [
      { phrase: 'sterile zone', ipa: '/ˈsteraɪl zəʊn/', meaningVi: 'khu vực sạch đã qua rà quét an ninh' },
      { phrase: 'ahead of schedule', ipa: '/əˈhed əv ˈʃedjuːl/', meaningVi: 'sớm hơn dự kiến / lịch trình' },
      { phrase: 'authorized personnel', ipa: '/ˈɔːθəraɪzd ˌpɜːrsəˈnel/', meaningVi: 'cán bộ, nhân sự được cấp phép vào' },
      { phrase: 'debussing', ipa: '/diːˈbʌsɪŋ/', meaningVi: 'quy trình yếu nhân bước xuống xe' },
    ],
  },
];
