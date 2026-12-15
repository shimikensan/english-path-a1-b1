export type SpeakingMockTrack = 'ielts_full' | 'job_interview' | 'esp_briefing';

export interface SpeakingMockQuestion {
  id: string;
  partLabel: string;
  questionEn: string;
  hintVi: string;
  cueCardBullets?: string[];
  prepSeconds?: number;
  speakSeconds: number;
}

export interface SpeakingMockTestPack {
  id: string;
  track: SpeakingMockTrack;
  titleVi: string;
  subtitleVi: string;
  targetLevel: string;
  estimatedMinutes: number;
  questions: SpeakingMockQuestion[];
}

export const SPEAKING_TRACK_META: Array<{
  id: SpeakingMockTrack;
  labelVi: string;
  shortLabelVi: string;
  descriptionVi: string;
}> = [
  {
    id: 'ielts_full',
    labelVi: 'Thi thử IELTS Speaking (Part 1–2–3)',
    shortLabelVi: 'IELTS Speaking',
    descriptionVi:
      'Mô phỏng phòng thi IELTS chuẩn 3 phần: Hỏi đáp mở đầu, Thẻ chủ đề 2 phút (Cue Card) và Thảo luận chuyên sâu.',
  },
  {
    id: 'job_interview',
    labelVi: 'Phỏng vấn Xin việc Tiếng Anh',
    shortLabelVi: 'Phỏng vấn việc làm',
    descriptionVi:
      'Luyện trả lời nhà tuyển dụng quốc tế: giới thiệu bản thân, điểm mạnh, xử lý tình huống và định hướng nghề nghiệp.',
  },
  {
    id: 'esp_briefing',
    labelVi: 'Tác nghiệp Chuyên ngành (ESP)',
    shortLabelVi: 'Chuyên ngành ESP',
    descriptionVi:
      'Báo cáo miệng chuyên ngành An ninh soi chiếu, Chế áp UAV/RF và Kiểm nghiệm an toàn thực phẩm.',
  },
];

export const SPEAKING_MOCK_PACKS: SpeakingMockTestPack[] = [
  // IELTS Speaking Packs
  {
    id: 'ielts_work_tech',
    track: 'ielts_full',
    titleVi: 'Đề 1: Công việc, Học tập & Công nghệ AI',
    subtitleVi: 'Part 1 (2 câu) · Part 2 Cue Card · Part 3 (2 câu)',
    targetLevel: 'Band 7.0+',
    estimatedMinutes: 8,
    questions: [
      {
        id: 'q1',
        partLabel: 'Part 1 · Khởi động',
        questionEn: 'Do you work or are you a student right now, and what do you enjoy most about your daily work or studies?',
        hintVi: 'Nêu ngắn gọn công việc/ngành học của bạn và 1–2 lý do bạn thấy hứng thú (30–45 giây).',
        speakSeconds: 45,
      },
      {
        id: 'q2',
        partLabel: 'Part 1 · Thói quen công nghệ',
        questionEn: 'How often do you use digital apps or artificial intelligence tools to help with your daily tasks?',
        hintVi: 'Trả lời tần suất + nêu 1 ví dụ cụ thể về ứng dụng bạn hay dùng hằng ngày.',
        speakSeconds: 45,
      },
      {
        id: 'q3',
        partLabel: 'Part 2 · Cue Card (Nói dài 1–2 phút)',
        questionEn:
          'Describe a useful skill or piece of technology that you learned to use recently and explain how it helped you.',
        hintVi: 'Có 60 giây chuẩn bị ý tưởng (hoặc bỏ qua để nói ngay). Cố gắng nói liên tục 1–2 phút đủ các ý gợi ý.',
        cueCardBullets: [
          'What the skill or technology is',
          'When and how you learned it',
          'Whether it was difficult at first',
          'Explain how it has improved your study or work',
        ],
        prepSeconds: 60,
        speakSeconds: 120,
      },
      {
        id: 'q4',
        partLabel: 'Part 3 · Thảo luận chuyên sâu',
        questionEn: 'Do you think automation and AI will create more jobs or replace more human workers in the next ten years?',
        hintVi: 'Nêu quan điểm cân bằng, giải thích lý do và đưa 1 ví dụ thực tế.',
        speakSeconds: 60,
      },
      {
        id: 'q5',
        partLabel: 'Part 3 · Thảo luận chuyên sâu',
        questionEn: 'What skills should schools focus on teaching young people to prepare them for a fast-changing future?',
        hintVi: 'Đề xuất 2 kỹ năng quan trọng (tư duy phản biện, ngoại ngữ, thích nghi...) và lý giải ngắn gọn.',
        speakSeconds: 60,
      },
    ],
  },
  {
    id: 'ielts_travel_culture',
    track: 'ielts_full',
    titleVi: 'Đề 2: Du lịch, Khám phá & Văn hóa',
    subtitleVi: 'Part 1 (2 câu) · Part 2 Cue Card · Part 3 (2 câu)',
    targetLevel: 'Band 7.0+',
    estimatedMinutes: 8,
    questions: [
      {
        id: 'q1',
        partLabel: 'Part 1 · Khởi động',
        questionEn: 'Do you prefer traveling to big, lively cities or quiet places close to nature? Why?',
        hintVi: 'Chọn 1 bên rõ ràng và giải thích bằng cảm nhận cá nhân (30–45 giây).',
        speakSeconds: 45,
      },
      {
        id: 'q2',
        partLabel: 'Part 1 · Khởi động',
        questionEn: 'When you visit a new place, do you like to plan every detail in advance or explore spontaneously?',
        hintVi: 'Nêu phong cách du lịch của bạn và lợi ích của cách đó.',
        speakSeconds: 45,
      },
      {
        id: 'q3',
        partLabel: 'Part 2 · Cue Card (Nói dài 1–2 phút)',
        questionEn: 'Describe a memorable journey or trip you took that changed your perspective in some way.',
        hintVi: 'Kể theo trình tự thời gian: đi đâu, với ai, trải nghiệm ấn tượng nhất và bài học rút ra.',
        cueCardBullets: [
          'Where you went and who accompanied you',
          'How you traveled there',
          'What memorable moments happened during the trip',
          'Explain why this journey left a lasting impression on you',
        ],
        prepSeconds: 60,
        speakSeconds: 120,
      },
      {
        id: 'q4',
        partLabel: 'Part 3 · Thảo luận chuyên sâu',
        questionEn: 'How has international tourism affected traditional local cultures in popular destinations?',
        hintVi: 'Phân tích cả mặt tích cực (kinh tế, quảng bá) và thách thức (thương mại hóa).',
        speakSeconds: 60,
      },
      {
        id: 'q5',
        partLabel: 'Part 3 · Thảo luận chuyên sâu',
        questionEn: 'Why is learning basic phrases in the local language helpful when traveling abroad?',
        hintVi: 'Nêu lợi ích về giao tiếp, sự tôn trọng văn hóa và xử lý tình huống.',
        speakSeconds: 60,
      },
    ],
  },
  {
    id: 'ielts_health_habits',
    track: 'ielts_full',
    titleVi: 'Đề 3: Sức khỏe, Thể thao & Lối sống đô thị',
    subtitleVi: 'Part 1 (2 câu) · Part 2 Cue Card · Part 3 (2 câu)',
    targetLevel: 'Band 7.0+',
    estimatedMinutes: 8,
    questions: [
      {
        id: 'q1',
        partLabel: 'Part 1 · Khởi động',
        questionEn: 'What do you usually do to stay healthy and manage stress during a busy week?',
        hintVi: 'Kể 1–2 thói quen tập luyện, ăn uống hoặc nghỉ ngơi của bạn.',
        speakSeconds: 45,
      },
      {
        id: 'q2',
        partLabel: 'Part 1 · Khởi động',
        questionEn: 'Are you more energetic in the early morning or late at night?',
        hintVi: 'Nêu rõ bạn thuộc kiểu người dậy sớm hay cú đêm và ví dụ thói quen.',
        speakSeconds: 45,
      },
      {
        id: 'q3',
        partLabel: 'Part 2 · Cue Card (Nói dài 1–2 phút)',
        questionEn: 'Describe a healthy habit you would like to develop or have recently started.',
        hintVi: 'Trình bày mạch lạc đủ 4 ý gợi ý để đạt điểm tốt ở phần Coherence.',
        cueCardBullets: [
          'What the habit is',
          'How and when you practice it',
          'What challenges you face keeping it consistent',
          'Explain how it benefits your physical or mental health',
        ],
        prepSeconds: 60,
        speakSeconds: 120,
      },
      {
        id: 'q4',
        partLabel: 'Part 3 · Thảo luận chuyên sâu',
        questionEn: 'Why do many people in modern cities struggle to maintain regular exercise routines?',
        hintVi: 'Nêu các yếu tố như áp lực giờ làm, di chuyển, thiếu không gian xanh.',
        speakSeconds: 60,
      },
      {
        id: 'q5',
        partLabel: 'Part 3 · Thảo luận chuyên sâu',
        questionEn: 'Should governments invest more in public parks and sports facilities or in healthcare treatment?',
        hintVi: 'So sánh phòng bệnh hơn chữa bệnh và nêu lập trường rõ ràng.',
        speakSeconds: 60,
      },
    ],
  },

  // Job Interview Packs
  {
    id: 'interview_general_pro',
    track: 'job_interview',
    titleVi: 'Phỏng vấn Chuyên viên & Quản lý Dự án',
    subtitleVi: '4 vòng hỏi đáp tuyển dụng thực tế',
    targetLevel: 'B2–C1',
    estimatedMinutes: 6,
    questions: [
      {
        id: 'q1',
        partLabel: 'Vòng 1 · Giới thiệu bản thân',
        questionEn: 'Thank you for joining us today. Could you tell me about yourself and highlight your most relevant experience?',
        hintVi: 'Cấu trúc Hiện tại → Kinh nghiệm nổi bật → Định hướng tương lai (45–60 giây).',
        speakSeconds: 60,
      },
      {
        id: 'q2',
        partLabel: 'Vòng 2 · Điểm mạnh & Năng lực',
        questionEn: 'What would you consider your greatest professional strength, and how have you applied it in a recent project?',
        hintVi: 'Nêu 1 điểm mạnh cốt lõi kèm ví dụ kết quả đo lường được.',
        speakSeconds: 60,
      },
      {
        id: 'q3',
        partLabel: 'Vòng 3 · Xử lý tình huống (STAR)',
        questionEn: 'Tell me about a time you faced a tight deadline or unexpected problem at work. How did you handle it?',
        hintVi: 'Áp dụng mô hình STAR: Situation (Bối cảnh) → Task → Action → Result.',
        speakSeconds: 75,
      },
      {
        id: 'q4',
        partLabel: 'Vòng 4 · Mục tiêu nghề nghiệp',
        questionEn: 'Where do you see yourself developing over the next three years, and why are you interested in this role?',
        hintVi: 'Gắn kết mục tiêu cá nhân với giá trị bạn mang lại cho đội nhóm.',
        speakSeconds: 60,
      },
    ],
  },
  {
    id: 'interview_technical_team',
    track: 'job_interview',
    titleVi: 'Phỏng vấn Kỹ thuật & Phối hợp Đội nhóm',
    subtitleVi: '4 câu hỏi về quy trình, kỷ luật & làm việc nhóm',
    targetLevel: 'B2',
    estimatedMinutes: 6,
    questions: [
      {
        id: 'q1',
        partLabel: 'Vòng 1 · Kinh nghiệm kỹ thuật',
        questionEn: 'Could you briefly describe a technical system, tool, or procedure that you work with regularly?',
        hintVi: 'Giải thích rõ ràng, dễ hiểu cho người nghe không chuyên sâu.',
        speakSeconds: 60,
      },
      {
        id: 'q2',
        partLabel: 'Vòng 2 · Đảm bảo chất lượng',
        questionEn: 'How do you double-check your work to avoid mistakes when operating under high pressure?',
        hintVi: 'Nhắc tới checklist, quy trình chuẩn và kiểm tra chéo.',
        speakSeconds: 60,
      },
      {
        id: 'q3',
        partLabel: 'Vòng 3 · Phối hợp nhóm',
        questionEn: 'Describe a situation where you had to cooperate with a colleague who had a different opinion from yours.',
        hintVi: 'Thể hiện thái độ lắng nghe, tôn trọng và tìm giải pháp chung.',
        speakSeconds: 75,
      },
      {
        id: 'q4',
        partLabel: 'Vòng 4 · Học hỏi liên tục',
        questionEn: 'How do you keep your professional skills and English communication up to date?',
        hintVi: 'Chia sẻ thói quen tự học và tinh thần cầu tiến của bạn.',
        speakSeconds: 60,
      },
    ],
  },

  // ESP Operational Speaking Packs
  {
    id: 'esp_security_briefing',
    track: 'esp_briefing',
    titleVi: 'Tác nghiệp Kiểm tra An ninh & Soi chiếu Sân bay',
    subtitleVi: '4 tình huống giao tiếp & báo cáo thực tế (ESP)',
    targetLevel: 'ESP · B2',
    estimatedMinutes: 6,
    questions: [
      {
        id: 'q1',
        partLabel: 'Tình huống 1 · Hướng dẫn hành khách',
        questionEn:
          'A foreign passenger approaches your security lane carrying a laptop, a bottle of water, and metal items. Politely instruct them on how to prepare for X-ray screening.',
        hintVi: 'Hướng dẫn ngắn gọn, lịch sự và rõ ràng từng bước đặt đồ vào khay soi chiếu.',
        speakSeconds: 45,
      },
      {
        id: 'q2',
        partLabel: 'Tình huống 2 · Kiểm tra bổ sung',
        questionEn:
          'The X-ray monitor shows a suspicious metal object inside a carry-on bag. Explain calmly to the passenger that you need to conduct a secondary manual inspection.',
        hintVi: 'Giữ giọng điệu bình tĩnh, chuyên nghiệp và đề nghị hành khách phối hợp mở hành lý.',
        speakSeconds: 50,
      },
      {
        id: 'q3',
        partLabel: 'Tình huống 3 · Báo cáo chỉ huy',
        questionEn:
          'Give a brief verbal status report to your team supervisor about a prohibited item that was detected, logged, and resolved without delaying the checkpoint.',
        hintVi: 'Nêu rõ: vị trí cổng, thời điểm, vật phẩm, hướng xử lý và trạng thái hiện tại.',
        speakSeconds: 60,
      },
      {
        id: 'q4',
        partLabel: 'Tình huống 4 · Bàn giao ca trực',
        questionEn:
          'You are handing over your shift at Checkpoint B. Summarize the equipment readiness and any important notes for the incoming officer.',
        hintVi: 'Báo cáo tình trạng máy soi, lưu lượng khách và lưu ý cần theo dõi tiếp.',
        speakSeconds: 60,
      },
    ],
  },
  {
    id: 'esp_uav_food_ops',
    track: 'esp_briefing',
    titleVi: 'Tác nghiệp Chế áp UAV/RF & An toàn Thực phẩm',
    subtitleVi: '4 tình huống báo cáo kỹ thuật chuyên ngành (ESP)',
    targetLevel: 'ESP · B2',
    estimatedMinutes: 6,
    questions: [
      {
        id: 'q1',
        partLabel: 'Tình huống 1 · Phát hiện tín hiệu RF',
        questionEn:
          'You detect an unauthorized drone signal on the 2.4 GHz frequency approaching Sector Alpha. Report the detection clearly to the command center.',
        hintVi: 'Nêu băng tần, hướng tiếp cận, khoảng cách ước lượng và yêu cầu xác nhận phương án.',
        speakSeconds: 50,
      },
      {
        id: 'q2',
        partLabel: 'Tình huống 2 · Phối hợp chế áp',
        questionEn:
          'Explain the safety checks you perform before activating directional jamming equipment near a protected perimeter.',
        hintVi: 'Nhắc tới hướng ăng-ten, vùng an toàn, tránh nhiễu thiết bị hợp pháp và báo cáo chỉ huy.',
        speakSeconds: 60,
      },
      {
        id: 'q3',
        partLabel: 'Tình huống 3 · Lấy mẫu phòng Lab',
        questionEn:
          'Briefly explain the proper procedure for receiving, labeling, and storing a fresh food sample for microbiological testing.',
        hintVi: 'Nêu rõ kiểm tra niêm phong, ghi nhãn mã mẫu và nhiệt độ bảo quản chuỗi lạnh.',
        speakSeconds: 60,
      },
      {
        id: 'q4',
        partLabel: 'Tình huống 4 · Kết luận an toàn',
        questionEn:
          'Give a short verbal summary confirming that the laboratory test results meet national food safety thresholds and the batch is cleared for use.',
        hintVi: 'Trình bày dứt khoát kết quả kiểm nghiệm, sự tuân thủ tiêu chuẩn và quyết định phê duyệt.',
        speakSeconds: 50,
      },
    ],
  },
];
