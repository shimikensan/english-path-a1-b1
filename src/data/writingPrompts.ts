export type WritingTaskCategory =
  | 'ielts_task2'
  | 'ielts_task1'
  | 'toeic_email'
  | 'cefr_paragraph'
  | 'esp_report'
  | 'free_writing';

export type WritingTargetLevel =
  | 'A2'
  | 'B1'
  | 'B2'
  | 'C1'
  | 'Band 6.5'
  | 'Band 7.5'
  | 'Band 8.0';

export interface WritingPromptItem {
  id: string;
  category: Exclude<WritingTaskCategory, 'free_writing'>;
  titleVi: string;
  promptEn: string;
  promptVi: string;
  recommendedLevel: WritingTargetLevel;
  minWords: number;
  maxWords: number;
  suggestedMinutes: number;
  usefulVocab: Array<{
    phrase: string;
    meaningVi: string;
  }>;
  sampleStarter?: string;
}

export interface WritingCategoryMeta {
  id: WritingTaskCategory;
  labelVi: string;
  shortLabelVi: string;
  descriptionVi: string;
  defaultTarget: WritingTargetLevel;
}

export const WRITING_CATEGORIES: WritingCategoryMeta[] = [
  {
    id: 'ielts_task2',
    labelVi: 'IELTS Writing Task 2',
    shortLabelVi: 'IELTS Task 2',
    descriptionVi: 'Bài luận học thuật nêu quan điểm, phân tích ưu nhược điểm hoặc giải pháp (250+ từ).',
    defaultTarget: 'Band 7.5',
  },
  {
    id: 'ielts_task1',
    labelVi: 'IELTS Writing Task 1',
    shortLabelVi: 'IELTS Task 1',
    descriptionVi: 'Thư trang trọng/bán trang trọng hoặc mô tả xu hướng số liệu ngắn gọn (150+ từ).',
    defaultTarget: 'Band 7.5',
  },
  {
    id: 'toeic_email',
    labelVi: 'Email công việc TOEIC',
    shortLabelVi: 'Email TOEIC',
    descriptionVi: 'Phản hồi email khách hàng, đối tác, đặt lịch họp và xử lý tình huống công sở (80–160 từ).',
    defaultTarget: 'B2',
  },
  {
    id: 'cefr_paragraph',
    labelVi: 'Đoạn văn CEFR (A1–C1)',
    shortLabelVi: 'CEFR A1–C1',
    descriptionVi: 'Luyện viết đoạn văn rõ ý về đời sống, thói quen, du lịch và mục tiêu học tập (60–180 từ).',
    defaultTarget: 'B1',
  },
  {
    id: 'esp_report',
    labelVi: 'Báo cáo Chuyên ngành (ESP)',
    shortLabelVi: 'Chuyên ngành ESP',
    descriptionVi: 'Báo cáo sự cố an ninh, nhật ký phát hiện UAV/RF và tóm tắt kiểm nghiệm thực phẩm.',
    defaultTarget: 'B2',
  },
  {
    id: 'free_writing',
    labelVi: 'Tự nhập đề bài / Viết tự do',
    shortLabelVi: 'Viết tự do',
    descriptionVi: 'Dán bất kỳ đề bài hoặc bài viết tiếng Anh nào của bạn để AI chấm điểm và nâng cấp.',
    defaultTarget: 'B2',
  },
];

export const WRITING_TARGET_LEVELS: WritingTargetLevel[] = [
  'A2',
  'B1',
  'B2',
  'C1',
  'Band 6.5',
  'Band 7.5',
  'Band 8.0',
];

export const WRITING_PROMPTS: WritingPromptItem[] = [
  // IELTS Task 2
  {
    id: 'ielts2_ai_education',
    category: 'ielts_task2',
    titleVi: 'Trí tuệ nhân tạo trong giáo dục hiện đại',
    promptEn:
      'Some people believe that artificial intelligence will eventually replace human teachers in classrooms. To what extent do you agree or disagree?',
    promptVi:
      'Một số người tin rằng trí tuệ nhân tạo cuối cùng sẽ thay thế giáo viên con người trong lớp học. Bạn đồng ý hay không đồng ý ở mức độ nào?',
    recommendedLevel: 'Band 7.5',
    minWords: 220,
    maxWords: 350,
    suggestedMinutes: 40,
    usefulVocab: [
      { phrase: 'personalized learning pace', meaningVi: 'nhịp độ học tập cá nhân hóa' },
      { phrase: 'emotional mentorship', meaningVi: 'sự dìu dắt về mặt cảm xúc' },
      { phrase: 'complementary tool', meaningVi: 'công cụ bổ trợ' },
      { phrase: 'indispensable role', meaningVi: 'vai trò không thể thay thế' },
      { phrase: 'critical thinking skills', meaningVi: 'kỹ năng tư duy phản biện' },
    ],
  },
  {
    id: 'ielts2_remote_work',
    category: 'ielts_task2',
    titleVi: 'Làm việc từ xa: Lợi ích và thách thức',
    promptEn:
      'More employees are choosing to work from home instead of commuting to an office. Do the advantages of remote work outweigh the disadvantages?',
    promptVi:
      'Ngày càng nhiều nhân viên chọn làm việc tại nhà thay vì đi làm ở văn phòng. Lợi ích của làm việc từ xa có vượt trội hơn bất lợi không?',
    recommendedLevel: 'Band 7.5',
    minWords: 220,
    maxWords: 350,
    suggestedMinutes: 40,
    usefulVocab: [
      { phrase: 'work-life balance', meaningVi: 'cân bằng công việc và cuộc sống' },
      { phrase: 'commuting expenses', meaningVi: 'chi phí đi lại' },
      { phrase: 'sense of isolation', meaningVi: 'cảm giác cô lập' },
      { phrase: 'spontaneous collaboration', meaningVi: 'sự phối hợp ngẫu hứng/linh hoạt' },
      { phrase: 'outweigh the drawbacks', meaningVi: 'vượt trội hơn các nhược điểm' },
    ],
  },
  {
    id: 'ielts2_urban_transport',
    category: 'ielts_task2',
    titleVi: 'Giải pháp giảm ùn tắc giao thông đô thị',
    promptEn:
      'Traffic congestion is becoming a serious problem in many major cities. What are the main causes of this issue, and what measures can governments take to solve it?',
    promptVi:
      'Ùn tắc giao thông đang trở thành vấn đề nghiêm trọng tại nhiều thành phố lớn. Nguyên nhân chính là gì và chính phủ có thể áp dụng những biện pháp nào?',
    recommendedLevel: 'Band 7.5',
    minWords: 220,
    maxWords: 350,
    suggestedMinutes: 40,
    usefulVocab: [
      { phrase: 'rapid urbanization', meaningVi: 'đô thị hóa nhanh chóng' },
      { phrase: 'public transit infrastructure', meaningVi: 'hạ tầng giao thông công cộng' },
      { phrase: 'alleviate congestion', meaningVi: 'giảm bớt tình trạng ùn tắc' },
      { phrase: 'congestion pricing', meaningVi: 'thu phí vào khu vực đông đúc' },
      { phrase: 'viable alternative', meaningVi: 'lựa chọn thay thế khả thi' },
    ],
  },

  // IELTS Task 1
  {
    id: 'ielts1_course_inquiry',
    category: 'ielts_task1',
    titleVi: 'Thư xin thông tin khóa học tiếng Anh nâng cao',
    promptEn:
      'You want to enroll in a short intensive English course abroad. Write a formal letter to the course coordinator to introduce your current level, ask about class schedules and fees, and request information about accommodation.',
    promptVi:
      'Bạn muốn đăng ký một khóa học tiếng Anh cấp tốc ngắn hạn ở nước ngoài. Hãy viết thư trang trọng gửi điều phối viên để giới thiệu trình độ hiện tại, hỏi về lịch học/học phí và chỗ ở.',
    recommendedLevel: 'Band 7.5',
    minWords: 140,
    maxWords: 220,
    suggestedMinutes: 20,
    usefulVocab: [
      { phrase: 'I am writing to inquire about', meaningVi: 'Tôi viết thư này để hỏi thông tin về' },
      { phrase: 'tuition fees and registration deadlines', meaningVi: 'học phí và hạn đăng ký' },
      { phrase: 'intensive curriculum', meaningVi: 'chương trình học chuyên sâu' },
      { phrase: 'on-campus accommodation', meaningVi: 'chỗ ở trong ký túc xá' },
      { phrase: 'I would greatly appreciate it if', meaningVi: 'Tôi sẽ rất cảm kích nếu' },
    ],
  },
  {
    id: 'ielts1_energy_trend',
    category: 'ielts_task1',
    titleVi: 'Mô tả xu hướng năng lượng tái tạo (2015–2025)',
    promptEn:
      'Summarize the following key data: Between 2015 and 2025, solar power generation in a European country rose sharply from 8% to 34% of total electricity, wind power grew steadily from 15% to 28%, while coal dropped markedly from 45% to 12%. Highlight the main trends and make relevant comparisons.',
    promptVi:
      'Tóm tắt dữ liệu sau: Từ 2015 đến 2025, điện mặt trời tăng mạnh từ 8% lên 34% tổng sản lượng điện, điện gió tăng đều từ 15% lên 28%, còn nhiệt điện than giảm sâu từ 45% xuống 12%. Nêu xu hướng chính và so sánh nổi bật.',
    recommendedLevel: 'Band 7.5',
    minWords: 140,
    maxWords: 220,
    suggestedMinutes: 20,
    usefulVocab: [
      { phrase: 'experienced a dramatic surge', meaningVi: 'chứng kiến mức tăng đột biến' },
      { phrase: 'witnessed a steady upward trend', meaningVi: 'ghi nhận xu hướng tăng đều đặn' },
      { phrase: 'declined markedly', meaningVi: 'giảm rõ rệt' },
      { phrase: 'by contrast / conversely', meaningVi: 'ngược lại' },
      { phrase: 'accounted for a third of', meaningVi: 'chiếm một phần ba tổng số' },
    ],
  },

  // TOEIC Email
  {
    id: 'toeic_reschedule_meeting',
    category: 'toeic_email',
    titleVi: 'Email dời lịch họp dự án với đối tác',
    promptEn:
      'You received an email from a client, Ms. Linda Park, confirming a project review meeting at 10:00 AM this Thursday. Write a polite response apologizing for a schedule conflict, proposing two alternative time slots, and confirming the agenda items.',
    promptVi:
      'Bạn nhận được email từ khách hàng (cô Linda Park) xác nhận cuộc họp đánh giá dự án vào 10h sáng thứ Năm này. Hãy viết email phản hồi lịch sự xin lỗi vì trùng lịch, đề xuất 2 khung giờ thay thế và xác nhận nội dung cuộc họp.',
    recommendedLevel: 'B2',
    minWords: 80,
    maxWords: 160,
    suggestedMinutes: 15,
    usefulVocab: [
      { phrase: 'unforeseen schedule conflict', meaningVi: 'sự trùng lịch ngoài dự kiến' },
      { phrase: 'apologize for any inconvenience', meaningVi: 'xin lỗi vì sự bất tiện này' },
      { phrase: 'propose two alternative slots', meaningVi: 'đề xuất hai khung giờ thay thế' },
      { phrase: 'confirm the meeting agenda', meaningVi: 'xác nhận chương trình họp' },
      { phrase: 'please let me know which works best', meaningVi: 'vui lòng cho biết khung giờ nào tiện nhất' },
    ],
  },
  {
    id: 'toeic_equipment_delay',
    category: 'toeic_email',
    titleVi: 'Email xử lý giao hàng trễ & đề xuất giải pháp',
    promptEn:
      'A supplier notified your department that an urgent shipment of technical equipment will be delayed by five days. Write an email to the supplier expressing concern, asking for the exact revised delivery date, and requesting partial delivery of critical components.',
    promptVi:
      'Nhà cung cấp thông báo lô thiết bị kỹ thuật khẩn cấp bị chậm 5 ngày. Hãy viết email bày tỏ sự quan ngại, yêu cầu ngày giao chính xác mới và đề nghị giao trước các linh kiện thiết yếu.',
    recommendedLevel: 'B2',
    minWords: 80,
    maxWords: 160,
    suggestedMinutes: 15,
    usefulVocab: [
      { phrase: 'express our concern regarding', meaningVi: 'bày tỏ lo ngại về việc' },
      { phrase: 'impact our operational timeline', meaningVi: 'ảnh hưởng đến tiến độ vận hành' },
      { phrase: 'revised delivery schedule', meaningVi: 'lịch giao hàng cập nhật' },
      { phrase: 'partial shipment of priority items', meaningVi: 'giao trước một phần hạng mục ưu tiên' },
      { phrase: 'prompt confirmation', meaningVi: 'xác nhận sớm' },
    ],
  },

  // CEFR Paragraph
  {
    id: 'cefr_daily_english_habit',
    category: 'cefr_paragraph',
    titleVi: 'Thói quen tự học tiếng Anh mỗi ngày',
    promptEn:
      'Write a short paragraph describing how you practice English every day, which skill you find most challenging, and what goal you want to achieve this year.',
    promptVi:
      'Viết một đoạn văn ngắn mô tả cách bạn luyện tiếng Anh mỗi ngày, kỹ năng nào bạn thấy khó nhất và mục tiêu bạn muốn đạt được trong năm nay.',
    recommendedLevel: 'B1',
    minWords: 60,
    maxWords: 160,
    suggestedMinutes: 15,
    usefulVocab: [
      { phrase: 'set aside thirty minutes', meaningVi: 'dành riêng 30 phút' },
      { phrase: 'build a consistent habit', meaningVi: 'xây dựng thói quen đều đặn' },
      { phrase: 'improve my pronunciation', meaningVi: 'cải thiện phát âm' },
      { phrase: 'communicate with confidence', meaningVi: 'giao tiếp tự tin' },
      { phrase: 'stay motivated', meaningVi: 'giữ vững động lực' },
    ],
  },
  {
    id: 'cefr_memorable_trip',
    category: 'cefr_paragraph',
    titleVi: 'Kể lại một chuyến đi đáng nhớ',
    promptEn:
      'Write a paragraph about a memorable trip you took with your family, friends, or colleagues. Mention where you went, what activities you enjoyed, and why it was unforgettable.',
    promptVi:
      'Viết một đoạn văn kể về chuyến đi đáng nhớ cùng gia đình, bạn bè hoặc đồng nghiệp. Nêu địa điểm, hoạt động bạn thích và lý do chuyến đi khó quên.',
    recommendedLevel: 'B1',
    minWords: 60,
    maxWords: 160,
    suggestedMinutes: 15,
    usefulVocab: [
      { phrase: 'breathtaking scenery', meaningVi: 'khung cảnh ngoạn mục' },
      { phrase: 'local specialties', meaningVi: 'đặc sản địa phương' },
      { phrase: 'recharge my batteries', meaningVi: 'nạp lại năng lượng' },
      { phrase: 'unforgettable memories', meaningVi: 'kỷ niệm khó quên' },
      { phrase: 'well worth the journey', meaningVi: 'rất xứng đáng cho chuyến đi' },
    ],
  },

  // ESP Professional Reports
  {
    id: 'esp_security_checkpoint',
    category: 'esp_report',
    titleVi: 'Báo cáo sự cố soi chiếu tại cổng kiểm tra an ninh',
    promptEn:
      'Write a concise operational incident report about a prohibited item detected during X-ray baggage screening at Checkpoint B. Include the time of detection, actions taken to verify and secure the item, passenger cooperation, and the final clearance status.',
    promptVi:
      'Viết báo cáo sự cố tác nghiệp ngắn gọn về một vật phẩm bị cấm được phát hiện qua máy soi X-ray tại Cổng B. Nêu thời điểm phát hiện, quy trình kiểm tra/niêm phong, thái độ hợp tác của hành khách và trạng thái thông quan cuối cùng.',
    recommendedLevel: 'B2',
    minWords: 90,
    maxWords: 180,
    suggestedMinutes: 20,
    usefulVocab: [
      { phrase: 'routine X-ray inspection', meaningVi: 'kiểm tra soi chiếu X-ray định kỳ' },
      { phrase: 'secondary manual screening', meaningVi: 'kiểm tra thủ công bổ sung' },
      { phrase: 'in accordance with safety protocol', meaningVi: 'theo đúng quy trình an toàn' },
      { phrase: 'confiscated and logged', meaningVi: 'tạm giữ và lập biên bản' },
      { phrase: 'resumed normal operations', meaningVi: 'khôi phục hoạt động bình thường' },
    ],
  },
  {
    id: 'esp_uav_detection_log',
    category: 'esp_report',
    titleVi: 'Báo cáo phát hiện & chế áp UAV xâm nhập khu vực cấm',
    promptEn:
      'Write a brief technical shift log reporting an unauthorized commercial drone detected on the 2.4 GHz RF band near Sector Alpha. Summarize the detection telemetry, directional jamming activation, safe landing outcome, and recommended follow-up inspection.',
    promptVi:
      'Viết nhật ký ca trực kỹ thuật ngắn báo cáo phát hiện flycam trái phép ở băng tần 2.4 GHz gần Khu vực Alpha. Tóm tắt thông số phát hiện, kích hoạt chế áp định hướng, kết quả hạ cánh an toàn và đề xuất kiểm tra bổ sung.',
    recommendedLevel: 'B2',
    minWords: 90,
    maxWords: 180,
    suggestedMinutes: 20,
    usefulVocab: [
      { phrase: 'RF spectrum monitoring', meaningVi: 'giám sát phổ tần vô tuyến' },
      { phrase: 'unauthorized aerial intrusion', meaningVi: 'xâm nhập đường không trái phép' },
      { phrase: 'directional jamming signal', meaningVi: 'tín hiệu chế áp định hướng' },
      { phrase: 'controlled emergency landing', meaningVi: 'hạ cánh khẩn cấp có kiểm soát' },
      { phrase: 'perimeter security integrity', meaningVi: 'an toàn vành đai bảo vệ' },
    ],
  },
  {
    id: 'esp_food_lab_summary',
    category: 'esp_report',
    titleVi: 'Báo cáo tóm tắt kết quả kiểm nghiệm an toàn thực phẩm',
    promptEn:
      'Write a short laboratory quality report summarizing the microbiological test results of an incoming fresh food batch. State the sampling procedure, storage temperature check, compliance with national safety thresholds, and final approval decision.',
    promptVi:
      'Viết báo cáo chất lượng phòng thí nghiệm ngắn tóm tắt kết quả kiểm nghiệm vi sinh của một lô thực phẩm tươi sống. Nêu quy trình lấy mẫu, kiểm tra nhiệt độ bảo quản, mức độ đạt chuẩn an toàn quốc gia và kết luận phê duyệt.',
    recommendedLevel: 'B2',
    minWords: 90,
    maxWords: 180,
    suggestedMinutes: 20,
    usefulVocab: [
      { phrase: 'representative sample collection', meaningVi: 'lấy mẫu đại diện' },
      { phrase: 'cold-chain storage temperature', meaningVi: 'nhiệt độ bảo quản chuỗi lạnh' },
      { phrase: 'microbiological assay', meaningVi: 'xét nghiệm phân tích vi sinh' },
      { phrase: 'within permissible safety limits', meaningVi: 'nằm trong ngưỡng an toàn cho phép' },
      { phrase: 'cleared for distribution', meaningVi: 'được phê duyệt đưa vào sử dụng' },
    ],
  },
];
