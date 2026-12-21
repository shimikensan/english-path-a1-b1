export type GuardDutyQuizDomain = 'vip' | 'key_area' | 'contingency';

export type GuardDutyQuizDifficulty = 'standard' | 'advanced' | 'critical';

export interface GuardDutyQuizDomainMeta {
  id: GuardDutyQuizDomain;
  shortLabelVi: string;
  labelVi: string;
  labelEn: string;
  descriptionVi: string;
}

export interface GuardDutySituationalQuestion {
  id: string;
  domain: GuardDutyQuizDomain;
  domainLabelVi: string;
  difficulty: GuardDutyQuizDifficulty;
  titleVi: string;
  speakerLabel: string;
  scenarioEn: string;
  questionEn: string;
  options: [string, string, string, string];
  correctIndex: number;
  explanationVi: string;
  keyPhraseEn: string;
  keyPhraseVi: string;
}

export const GUARD_DUTY_QUIZ_DOMAINS: GuardDutyQuizDomainMeta[] = [
  {
    id: 'vip',
    shortLabelVi: 'Bảo vệ yếu nhân',
    labelVi: 'Bảo vệ Đối tượng cảnh vệ (VIPs & Dignitaries)',
    labelEn: 'VIPs & Dignitaries Protection',
    descriptionVi: 'Đội hình hộ tống, lên/xuống xe đoàn yếu nhân, lá chắn thân người và báo cáo bộ đàm.',
  },
  {
    id: 'key_area',
    shortLabelVi: 'Khu vực trọng yếu',
    labelVi: 'Bảo vệ Khu vực trọng yếu (Key Areas & HQ)',
    labelEn: 'Key Areas & Headquarters Security',
    descriptionVi: 'Ba vành đai an ninh, kiểm soát thẻ & xe, xử lý vật thể khả nghi và drone trái phép.',
  },
  {
    id: 'contingency',
    shortLabelVi: 'Sự kiện & Khẩn cấp',
    labelVi: 'Sự kiện đặc biệt & Tình huống khẩn cấp',
    labelEn: 'Special Events & Contingency Operations',
    descriptionVi: 'Rà quét TSCM, an toàn thực phẩm, chốt tuyến, phong tỏa và sơ tán khẩn cấp.',
  },
];

export const GUARD_DUTY_FINAL_QUIZ: GuardDutySituationalQuestion[] = [
  // =========================================================================
  // DOMAIN 1: VIPs & Dignitaries Protection (5 situational questions)
  // =========================================================================
  {
    id: 'gd_fq_01',
    domain: 'vip',
    domainLabelVi: 'Bảo vệ yếu nhân',
    difficulty: 'critical',
    titleVi: 'Áp sát bất ngờ khi yếu nhân xuống xe (Debussing)',
    speakerLabel: 'Lead CPO · Radio Channel 1',
    scenarioEn:
      'The motorcade has stopped at the north entrance of the conference center. As the Visiting Head of State begins debussing, an unidentified man breaks past the media rope and rushes within three meters of the rear door.',
    questionEn: 'What is the immediate tactical action and radio command you should execute?',
    options: [
      'Form an immediate body shield around the Guard Target, push back into the armored vehicle or pivot to the sterile corridor, and call "Threat at rear door—cover and move!"',
      'Leave the VIP at the curb while every officer runs across the street to question the man.',
      'Open all remaining motorcade doors and ask nearby reporters to film the suspect for identification.',
      'Wait for the Advance Team to finish their coffee briefing inside the lobby before reacting.',
    ],
    correctIndex: 0,
    explanationVi:
      'Quy tắc cốt lõi khi có mối đe dọa bất ngờ lúc debussing là bảo vệ tính mạng đối tượng cảnh vệ trước tiên: lập tức tạo lá chắn thân người (body shield), che chắn đưa yếu nhân rút vào xe bọc thép hoặc hành lang sạch an ninh (sterile corridor), tuyệt đối không để trống yếu nhân để đuổi theo đối tượng.',
    keyPhraseEn: 'Form an immediate body shield, cover the Guard Target, and move to the sterile corridor.',
    keyPhraseVi: 'Lập tức tạo lá chắn thân người, che chắn đối tượng cảnh vệ và di chuyển vào hành lang sạch an ninh.',
  },
  {
    id: 'gd_fq_02',
    domain: 'vip',
    domainLabelVi: 'Bảo vệ yếu nhân',
    difficulty: 'standard',
    titleVi: 'Báo cáo di chuyển đoàn xe cho Trung tâm chỉ huy',
    speakerLabel: 'Command Center · Main Net',
    scenarioEn:
      'Your motorcade carrying the Prime Minister has just left the government residence and entered the cleared primary avenue. Command Center requests a concise real-time movement update.',
    questionEn: 'Which radio transmission follows standard close protection protocol?',
    options: [
      'Principal is on the move, all five vehicles accounted for, rolling along the primary avenue, ETA seven minutes to the National Assembly Building.',
      'We probably started driving a few minutes ago and might reach the meeting sometime before lunch.',
      'The Prime Minister seems happy in the back seat and the weather looks very sunny along the street.',
      'Please call my personal phone later because the car windows are open right now.',
    ],
    correctIndex: 0,
    explanationVi:
      'Bản tin bộ đàm chuẩn quốc tế phải ngắn gọn, đủ 4 thông tin then chốt: trạng thái yếu nhân (Principal is on the move), quân số xe (all five vehicles accounted for), tuyến đang đi (primary avenue) và thời gian dự kiến đến (ETA seven minutes).',
    keyPhraseEn: 'Principal is on the move, ETA seven minutes to the National Assembly Building.',
    keyPhraseVi: 'Đối tượng bảo vệ đang di chuyển, dự kiến đến Tòa nhà Quốc hội trong bảy phút nữa.',
  },
  {
    id: 'gd_fq_03',
    domain: 'vip',
    domainLabelVi: 'Bảo vệ yếu nhân',
    difficulty: 'advanced',
    titleVi: 'Điều chỉnh đội hình hộ tống qua sảnh đông người',
    speakerLabel: 'Advance Team · Lobby Post',
    scenarioEn:
      'The General Secretary is scheduled to walk through a crowded exhibition lobby in two minutes. The Advance Team reports heavy congestion on the left flank near the glass entrance.',
    questionEn: 'Which instruction best coordinates the close protection team?',
    options: [
      'Tighten the diamond escort formation, reinforce the left flank, and guide the Principal steadily along the cleared center lane to the private elevator.',
      'Break into single file thirty meters apart so the Principal can greet every visitor unattended.',
      'Ask the lead officers to turn their backs completely toward the crowd to check their watches.',
      'Postpone radio checks until after the exhibition finishes next week.',
    ],
    correctIndex: 0,
    explanationVi:
      'Khi đi qua khu vực đông người, đội cận vệ phải siết chặt đội hình hình thoi (diamond escort formation), tăng cường che chắn phía sườn có nguy cơ cao (left flank) và dẫn yếu nhân di chuyển ổn định theo luồng đã dọn sẵn.',
    keyPhraseEn: 'Hold a tight diamond escort formation and reinforce the left flank.',
    keyPhraseVi: 'Giữ chặt đội hình hộ tống hình thoi và tăng cường che chắn bên sườn trái.',
  },
  {
    id: 'gd_fq_04',
    domain: 'vip',
    domainLabelVi: 'Bảo vệ yếu nhân',
    difficulty: 'standard',
    titleVi: 'Kiểm tra bộ đàm trước giờ yếu nhân lên xe (Embussing)',
    speakerLabel: 'Lead CPO · Pre-Departure',
    scenarioEn:
      'You are five minutes from departure with the President of the State. Two outer posts have not yet confirmed radio clarity on the primary tactical channel.',
    questionEn: 'What is the most appropriate pre-departure command?',
    options: [
      'Radio check, all positions report status on the primary channel before embussing; confirm comms are loud and clear before the motorcade rolls.',
      'Begin embussing immediately and assume every silent post has no technical issues.',
      'Switch every team to a different random channel without notifying the Command Center.',
      'Send written letters to the outer posts to ask whether their radios are working.',
    ],
    correctIndex: 0,
    explanationVi:
      'Trước khi yếu nhân lên xe (embussing), bắt buộc phải hoàn tất kiểm tra liên lạc bộ đàm chiến thuật (tactical radio check) để bảo đảm toàn bộ chốt báo cáo nghe rõ (loud and clear) trên cùng kênh chỉ huy.',
    keyPhraseEn: 'Radio check, all positions report status before embussing.',
    keyPhraseVi: 'Kiểm tra bộ đàm, tất cả các vị trí báo cáo trạng thái trước khi yếu nhân lên xe.',
  },
  {
    id: 'gd_fq_05',
    domain: 'vip',
    domainLabelVi: 'Bảo vệ yếu nhân',
    difficulty: 'advanced',
    titleVi: 'Khảo sát địa điểm trú ẩn an toàn (Safe Haven)',
    speakerLabel: 'Detail Leader · Advance Brief',
    scenarioEn:
      'While conducting a walkthrough ahead of a high-ranking leader’s bilateral reception, you discover that the planned corridor safe haven is currently blocked by stacked banquet tables and locked from the outside.',
    questionEn: 'Which action should the Advance Team report and execute immediately?',
    options: [
      'Report the obstruction immediately, clear all obstacles, verify unobstructed interior locking access to the safe haven, and designate a backup shelter room.',
      'Ignore the blocked room because emergency incidents rarely happen during official receptions.',
      'Leave the tables stacked in front of the door so guests have a convenient place to rest drinks.',
      'Cancel the entire diplomatic visit on your own authority without informing the Command Center.',
    ],
    correctIndex: 0,
    explanationVi:
      'Tổ tiền trạm (Advance Team) phải bảo đảm địa điểm trú ẩn an toàn (safe haven) luôn thông thoáng, khóa được từ bên trong và luôn có phương án dự phòng trước giờ yếu nhân tới.',
    keyPhraseEn: 'Verify unobstructed access to the safe haven and designate a backup room.',
    keyPhraseVi: 'Xác nhận lối vào địa điểm trú ẩn an toàn không bị cản trở và bố trí phòng dự phòng.',
  },

  // =========================================================================
  // DOMAIN 2: Key Areas & Headquarters Security (5 situational questions)
  // =========================================================================
  {
    id: 'gd_fq_06',
    domain: 'key_area',
    domainLabelVi: 'Khu vực trọng yếu',
    difficulty: 'standard',
    titleVi: 'Kiểm soát thẻ tại ranh giới khu vực sạch an ninh (Sterile Area)',
    speakerLabel: 'Static Guard Post 2 · Inner Perimeter',
    scenarioEn:
      'A contractor without a visible security badge tries to walk past the inner perimeter turnstile carrying a sealed tool bag, saying he is late to fix the air conditioner inside the Presidential Palace briefing room.',
    questionEn: 'How should you respond in professional English?',
    options: [
      'Sir, please halt here. Only authorized personnel with a valid security badge may enter the sterile area, and your tool bag must be screened before I verify your clearance.',
      'Go ahead quickly since the meeting is about to start, and ask someone inside for a badge later.',
      'Hand him your own officer badge so he can pass through the electronic turnstile faster.',
      'Let him drop his unscreened tool bag inside the briefing room while you inspect his ID tomorrow.',
    ],
    correctIndex: 0,
    explanationVi:
      'Tại ranh giới vành đai trong và khu vực vô trùng (sterile area), phải giữ nguyên tắc lịch sự nhưng dứt khoát: yêu cầu dừng lại, xuất trình thẻ hợp lệ (authorized personnel only) và soi chiếu toàn bộ túi dụng cụ trước khi cho vào.',
    keyPhraseEn: 'Only authorized personnel with a valid security badge may enter the sterile area.',
    keyPhraseVi: 'Chỉ nhân sự được phép có thẻ an ninh hợp lệ mới được đi vào khu vực sạch an ninh.',
  },
  {
    id: 'gd_fq_07',
    domain: 'key_area',
    domainLabelVi: 'Khu vực trọng yếu',
    difficulty: 'standard',
    titleVi: 'Kiểm tra xe giao hàng vào cổng mục tiêu trọng yếu',
    speakerLabel: 'Vehicle Gate Checkpoint · Outer Perimeter',
    scenarioEn:
      'A courier van arrives at the service gate of the National Assembly Building delivering printed documents. The driver remains inside with the engine running and asks why inspection is necessary.',
    questionEn: 'What is the proper screening instruction to give the driver?',
    options: [
      'Please stop the engine, open the trunk and hood, and remain seated while our team conducts mandatory undercarriage mirror and vehicle gate screening.',
      'Keep driving slowly past the barrier while throwing the boxes through the open window.',
      'Leave the engine running unattended and step into the restricted zone to deliver it yourself.',
      'Skip the undercarriage inspection because paper documents are never considered a security risk.',
    ],
    correctIndex: 0,
    explanationVi:
      'Quy trình kiểm tra phương tiện tại cổng (vehicle gate screening) luôn bắt buộc tài xế tắt máy, mở cốp/nắp ca-pô, ngồi yên vị trí để cán bộ soi gầm bằng gương và kiểm tra toàn diện.',
    keyPhraseEn: 'Stop the engine, open the trunk, and remain seated for vehicle gate screening.',
    keyPhraseVi: 'Tắt máy, mở cốp và ngồi yên để kiểm tra phương tiện tại cổng.',
  },
  {
    id: 'gd_fq_08',
    domain: 'key_area',
    domainLabelVi: 'Khu vực trọng yếu',
    difficulty: 'critical',
    titleVi: 'Phát hiện vật thể vô chủ sát Vọng gác cố định',
    speakerLabel: 'Patrol Officer · Restricted Zone',
    scenarioEn:
      'While patrolling the west fence of a critical facility, you notice an unattended dark backpack resting against a utility pillar with no owner nearby.',
    questionEn: 'Which sequence of actions strictly obeys guard duty SOP?',
    options: [
      'Do not touch or move the bag; cordon off at least fifty meters, halt nearby foot traffic, keep CCTV locked on the object, and report a suspicious object to the Control Room for EOD.',
      'Pick up the backpack and shake it gently to hear if there is a phone or water bottle inside.',
      'Carry the bag into the guard booth so it stays dry if it starts raining.',
      'Move only two meters away and announce the all-clear before anyone checks the item.',
    ],
    correctIndex: 0,
    explanationVi:
      'Tuyệt đối không chạm hoặc di chuyển vật thể khả nghi (suspicious object). Phải lập vành đai phong tỏa tối thiểu 50m, dừng người qua lại, xoay camera giám sát và báo ngay cho Phòng điều hành gọi lực lượng rà phá bom mìn (EOD).',
    keyPhraseEn: 'Do not touch the suspicious object; cordon off fifty meters and notify EOD.',
    keyPhraseVi: 'Không chạm vào vật thể khả nghi; lập vành đai phong tỏa 50 mét và báo đội EOD.',
  },
  {
    id: 'gd_fq_09',
    domain: 'key_area',
    domainLabelVi: 'Khu vực trọng yếu',
    difficulty: 'critical',
    titleVi: 'Phát hiện drone trái phép bay treo trên vành đai ngoài',
    speakerLabel: 'Static Post 4 · North Fence',
    scenarioEn:
      'During night watch, you spot a small quadcopter with blinking red lights hovering roughly 70 meters above the outer perimeter lawn of the headquarters, drifting toward the main building.',
    questionEn: 'Which radio alert gives the Control Room complete actionable data?',
    options: [
      'Alert: Unauthorized drone sighted over the north lawn, altitude 70 meters, moving south toward the main building. Holding post, tracking visually, and requesting Counter-UAS support.',
      'Something small with red lights is floating near the trees, maybe it will fly away by itself.',
      'Leaving my guard post now to chase the lights outside the gate without backup.',
      'Please ignore the north lawn camera feed until the next shift starts at 06:00.',
    ],
    correctIndex: 0,
    explanationVi:
      'Bản tin phát hiện drone trái phép (unauthorized drone) cần nêu rõ: vị trí, độ cao, hướng di chuyển, khẳng định giữ nguyên vọng gác (holding post), duy trì quan sát trực quan và yêu cầu lực lượng C-UAS hỗ trợ.',
    keyPhraseEn: 'Alert: Unauthorized drone sighted, altitude 70 meters, requesting Counter-UAS support.',
    keyPhraseVi: 'Báo động: Phát hiện drone trái phép, độ cao 70 mét, yêu cầu lực lượng phòng chống UAV hỗ trợ.',
  },
  {
    id: 'gd_fq_10',
    domain: 'key_area',
    domainLabelVi: 'Khu vực trọng yếu',
    difficulty: 'advanced',
    titleVi: 'Xử lý phóng viên vượt vành đai giữa (Middle Perimeter)',
    speakerLabel: 'Checkpoint Bravo · Middle Perimeter',
    scenarioEn:
      'Two accredited journalists try to step across the middle perimeter line into the inner restricted courtyard without a press escort officer, claiming they only need one quick photo.',
    questionEn: 'What is the proper response while maintaining perimeter discipline?',
    options: [
      'Hold the middle perimeter firmly and politely instruct them that authorized personnel only may proceed beyond this line until the press escort officer confirms clearance.',
      'Open the inner barrier for two minutes because holding a press badge grants unlimited entry everywhere.',
      'Argue loudly with the journalists while abandoning your checkpoint lane completely.',
      'Allow them into the sterile area as long as they promise not to upload the photo until tonight.',
    ],
    correctIndex: 0,
    explanationVi:
      'Việc phân lớp vành đai (outer / middle / inner perimeter) đòi hỏi kỷ luật nghiêm: thẻ báo chí không đồng nghĩa quyền tự do vào khu vực hạn chế (restricted zone). Phải giữ chốt lịch sự và chờ sĩ quan dẫn đoàn báo chí xác nhận.',
    keyPhraseEn: 'Hold the middle perimeter; authorized personnel only beyond this checkpoint.',
    keyPhraseVi: 'Giữ chặt vành đai giữa; chỉ nhân sự được phép mới qua chốt kiểm soát này.',
  },

  // =========================================================================
  // DOMAIN 3: Special Events & Contingency Operations (5 situational questions)
  // =========================================================================
  {
    id: 'gd_fq_11',
    domain: 'contingency',
    domainLabelVi: 'Sự kiện & Khẩn cấp',
    difficulty: 'advanced',
    titleVi: 'Xác nhận rà quét an ninh & chống nghe lén (TSCM) trước hội nghị',
    speakerLabel: 'Sweep Team Lead · Plenary Hall A',
    scenarioEn:
      'Two hours before an international summit begins, K-9 units have completed the explosive detection sweep and technical specialists finished inspecting microphones, walls, and ceilings for hidden listening devices.',
    questionEn: 'Which handover report confirms the room is ready for close protection?',
    options: [
      'Plenary Hall A has completed explosive detection sweeping and TSCM checks; the area is now sealed and sterile with static guards stationed at all doors.',
      'We walked through the room quickly and turned on the lights, so anyone can move chairs around freely.',
      'TSCM checks were skipped on the ceiling panels because we ran slightly behind schedule.',
      'Leave all hall doors unlocked and unguarded until the dignitaries arrive in two hours.',
    ],
    correctIndex: 0,
    explanationVi:
      'Sau khi hoàn tất cả rà quét vật liệu nổ (explosive detection sweeping) lẫn rà soát chống thiết bị gián điệp (TSCM), phải báo cáo rõ khu vực đã niêm phong sạch an ninh (sealed and sterile) và có cảnh vệ chốt giữ toàn bộ cửa.',
    keyPhraseEn: 'Plenary Hall A has completed security sweeping and TSCM; area is now sealed and sterile.',
    keyPhraseVi: 'Hội trường toàn thể A đã hoàn tất rà quét an ninh và TSCM; khu vực đã niêm phong sạch an ninh.',
  },
  {
    id: 'gd_fq_12',
    domain: 'contingency',
    domainLabelVi: 'Sự kiện & Khẩn cấp',
    difficulty: 'standard',
    titleVi: 'Quy trình kiểm tra an toàn thực phẩm tiệc chiêu đãi yếu nhân',
    speakerLabel: 'Banquet Security Liaison · Kitchen Zone',
    scenarioEn:
      'A newly delivered tray of seafood for the diplomatic banquet arrives without a tamper-evident seal or sample log from the approved catering supplier.',
    questionEn: 'What decision should you enforce immediately?',
    options: [
      'Deny entry into the sterile kitchen zone, quarantine the unsealed tray, and require food safety inspection and rapid toxin testing before any item is approved for serving.',
      'Approve the tray immediately so the chefs can avoid delaying the dinner schedule.',
      'Taste a small piece of seafood yourself and sign the clearance certificate on the spot.',
      'Mix the unsealed seafood with inspected trays so nobody notices the missing documentation.',
    ],
    correctIndex: 0,
    explanationVi:
      'Trong sự kiện đặc biệt quan trọng, thực phẩm phục vụ yếu nhân phải qua kiểm tra an toàn thực phẩm (food safety inspection) và chuỗi niêm phong. Mọi khay hàng thiếu niêm phong phải bị cách ly ngay.',
    keyPhraseEn: 'Quarantine the unsealed tray and require food safety inspection before approval.',
    keyPhraseVi: 'Cách ly khay thực phẩm chưa niêm phong và yêu cầu kiểm tra an toàn thực phẩm trước khi duyệt.',
  },
  {
    id: 'gd_fq_13',
    domain: 'contingency',
    domainLabelVi: 'Sự kiện & Khẩn cấp',
    difficulty: 'advanced',
    titleVi: 'Điều phối chuyển từ tuyến chính sang tuyến dự phòng',
    speakerLabel: 'Command Center · Traffic Alert',
    scenarioEn:
      'Five minutes before motorcade launch, traffic monitoring detects an overturned tanker blocking the primary route near Junction 3. The alternate route has already been swept by the Advance Team.',
    questionEn: 'What is the correct coordination order to issue over the command net?',
    options: [
      'Primary route compromised at Junction 3. Shift rolling route lockdown to the cleared alternate route immediately and update all escort vehicles with the revised ETA.',
      'Launch the motorcade straight into the blocked junction and wait beside the tanker until it clears.',
      'Split the motorcade so half the vehicles take the primary route and half take random side alleys.',
      'Disable GPS and stop reporting ETA updates to the Command Center.',
    ],
    correctIndex: 0,
    explanationVi:
      'Mục đích chuẩn bị song song tuyến chính và tuyến dự phòng (primary & alternate route) là để lập tức chuyển lệnh chốt tuyến cuốn chiếu (rolling route lockdown) sang tuyến dự phòng an toàn và cập nhật ETA cho cả đoàn.',
    keyPhraseEn: 'Shift rolling route lockdown to the cleared alternate route immediately.',
    keyPhraseVi: 'Lập tức chuyển lệnh chốt tuyến cuốn chiếu sang tuyến đường dự phòng đã rà sạch.',
  },
  {
    id: 'gd_fq_14',
    domain: 'contingency',
    domainLabelVi: 'Sự kiện & Khẩn cấp',
    difficulty: 'critical',
    titleVi: 'Kích hoạt phong tỏa & sơ tán khẩn cấp trong hội nghị',
    speakerLabel: 'Unified Command Center · Code Red',
    scenarioEn:
      'During the keynote speech at a specially important event, a credible security threat forces the Command Center to call Code Red. The armored backup vehicle is staged at underground Exit Charlie.',
    questionEn: 'Which command executes both lockdown and evacuation properly?',
    options: [
      'Code Red—initiate immediate lockdown of the main hall, activate Contingency Plan Bravo, and commence emergency evacuation of the Guard Target via underground Exit Charlie.',
      'Open every exterior exit simultaneously and tell the VIP to take a public taxi outside.',
      'Stand down all inner perimeter officers so they can help carry sound equipment off the stage.',
      'Wait twenty minutes after the threat ends before notifying the medical and QRF units.',
    ],
    correctIndex: 0,
    explanationVi:
      'Khi phát lệnh Báo động đỏ (Code Red), phải đồng thời phong tỏa khu vực (lockdown), kích hoạt phương án khẩn cấp (Contingency Plan) và bắt đầu sơ tán yếu nhân qua lối phụ đã bố trí xe bọc thép (emergency evacuation).',
    keyPhraseEn: 'Code Red—initiate immediate lockdown and commence emergency evacuation via Exit Charlie.',
    keyPhraseVi: 'Báo động đỏ—phong tỏa ngay lập tức và bắt đầu sơ tán khẩn cấp qua Lối ra Charlie.',
  },
  {
    id: 'gd_fq_15',
    domain: 'contingency',
    domainLabelVi: 'Sự kiện & Khẩn cấp',
    difficulty: 'standard',
    titleVi: 'Quy tắc hạ lệnh giải tỏa (Stand Down) sau sự cố',
    speakerLabel: 'Post 5 · East Driveway',
    scenarioEn:
      'The EOD unit finished inspecting the suspicious package and packed up their gear, and one journalist shouts that everything looks safe. However, the Command Center has not yet transmitted the official all-clear signal.',
    questionEn: 'How should the officer at Post 5 respond?',
    options: [
      'Maintain the lockdown at Post 5 and do not stand down until the Command Center confirms the official all-clear signal and authorizes sequential release.',
      'Remove the barriers immediately because the journalist believes the situation is safe.',
      'Turn off the post radio and go straight to the parking lot since EOD left the driveway.',
      'Allow unscreened vehicles to flood the inner perimeter before logging final timestamps.',
    ],
    correctIndex: 0,
    explanationVi:
      'Nguyên tắc thép sau tình huống khẩn cấp: tuyệt đối không tự ý rời vị trí hoặc mở rào chắn cho đến khi Trung tâm chỉ huy phát tín hiệu an toàn chính thức (all-clear signal) và cho phép giải tỏa theo trình tự (stand down in sequence).',
    keyPhraseEn: 'Do not stand down until Command confirms the official all-clear signal.',
    keyPhraseVi: 'Không được hạ lệnh giải tỏa cho đến khi Chỉ huy xác nhận tín hiệu an toàn chính thức.',
  },
];
