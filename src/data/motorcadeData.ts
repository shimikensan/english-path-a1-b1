export type MotorcadeFormationId = 'standard' | 'high_risk' | 'roadblock' | 'curbside';

export type MotorcadeUnitKind =
  | 'pilot'
  | 'motorcycle'
  | 'lead'
  | 'ewv'
  | 'vip'
  | 'follow'
  | 'cat'
  | 'medical'
  | 'tail';

export interface MotorcadeUnitNode {
  id: string;
  callsign: string;
  kind: MotorcadeUnitKind;
  nameEn: string;
  nameVi: string;
  /** SVG coordinates inside viewBox 0 0 680 340 */
  x: number;
  y: number;
  /** Degrees rotation, 0 = facing UP (direction of travel) */
  angle?: number;
  roleVi: string;
  spacingNoteVi: string;
  radioPhraseEn: string;
  radioPhraseVi: string;
}

export interface MotorcadeFormationMeta {
  id: MotorcadeFormationId;
  shortLabelVi: string;
  titleVi: string;
  titleEn: string;
  speedRangeVi: string;
  spacingSummaryVi: string;
  descriptionVi: string;
  units: MotorcadeUnitNode[];
  /** Optional SVG arrows/labels to highlight tactical flow */
  laneLabelVi: string;
  showCurb?: boolean;
  showBlockedCar?: boolean;
}

export interface EscortManeuverItem {
  id: string;
  code: string;
  titleVi: string;
  titleEn: string;
  goalVi: string;
  stepsVi: [string, string, string];
  safetyNoteVi: string;
  commandEn: string;
  commandVi: string;
  diagramType: 'pinning' | 'boxing' | 'roadblock' | 'lane_shield' | 'evasive' | 'cross_deck';
}

export type RadioCommandCategory = 'spacing' | 'hazard' | 'reroute' | 'emergency';

export interface EmergencyRadioCommand {
  id: string;
  category: RadioCommandCategory;
  categoryLabelVi: string;
  urgency: 'normal' | 'caution' | 'critical';
  situationVi: string;
  commandEn: string;
  commandVi: string;
  readbackEn: string;
  readbackVi: string;
}

export interface MotorcadeVocabTerm {
  word: string;
  ipa: string;
  pos: 'noun' | 'verb' | 'adj' | 'phrase';
  meaningVi: string;
  exampleEn: string;
  exampleVi: string;
}

export interface FormationSpacingGuide {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  label: string;
  orientation: 'vertical' | 'horizontal';
  color?: string;
}

export const MOTORCADE_FORMATIONS: MotorcadeFormationMeta[] = [
  {
    id: 'standard',
    shortLabelVi: 'Nghi lễ chuẩn',
    titleVi: 'Đội hình hộ tống chuẩn nghi lễ & di chuyển nội đô',
    titleEn: 'Standard Ceremonial & Urban Motorcade Formation',
    speedRangeVi: '40 – 60 km/h',
    spacingSummaryVi: 'Giãn cách 5–8 m giữa các xe trọng yếu',
    descriptionVi:
      'Đội hình cơ bản theo thứ tự ưu tiên từ mũi dẫn đường tới xe khóa đuôi, bảo đảm đồng thời yếu tố nghi lễ, chế áp điện tử, phản ứng nhanh và sẵn sàng y tế.',
    laneLabelVi: 'Hướng di chuyển ↑ (2–3 làn ưu tiên đã phân luồng)',
    units: [
      {
        id: 'std_pilot',
        callsign: 'PILOT-1',
        kind: 'pilot',
        nameEn: 'Pilot / Sweep Car',
        nameVi: 'Xe mở đường / rà tuyến',
        x: 340,
        y: 38,
        roleVi: 'Chạy trước đoàn 30–60 giây để kiểm tra mặt đường, chướng ngại vật, đèn tín hiệu và báo sớm về nút giao.',
        spacingNoteVi: 'Cách Lead Vehicle 50–100 m',
        radioPhraseEn: 'Pilot One clear through Junction Four; primary lane open for convoy.',
        radioPhraseVi: 'Xe mở đường đã qua Nút giao Bốn; làn chính thông thoáng cho đoàn.',
      },
      {
        id: 'std_moto_l',
        callsign: 'MOTO-L1',
        kind: 'motorcycle',
        nameEn: 'Lead Outrider (Left)',
        nameVi: 'Mô tô dẫn đường trái (chữ V)',
        x: 245,
        y: 82,
        roleVi: 'Chạy chếch trước bên trái tạo đội hình chữ V, nhắc phương tiện dân sự dạt lề và sẵn sàng khóa giao lộ trái.',
        spacingNoteVi: 'Chếch 45° trước xe Lead',
        radioPhraseEn: 'Outrider Left holding the left curb line; civilian traffic yielding.',
        radioPhraseVi: 'Mô tô trái đang giữ vạch lề trái; xe dân sự đã nhường đường.',
      },
      {
        id: 'std_moto_r',
        callsign: 'MOTO-R1',
        kind: 'motorcycle',
        nameEn: 'Lead Outrider (Right)',
        nameVi: 'Mô tô dẫn đường phải (chữ V)',
        x: 435,
        y: 82,
        roleVi: 'Chạy chếch trước bên phải tạo mũi chữ V nghi lễ, che góc khuất từ các ngõ nhánh và vỉa hè bên phải.',
        spacingNoteVi: 'Chếch 45° trước xe Lead',
        radioPhraseEn: 'Outrider Right clearing side alley Bravo; clear to advance.',
        radioPhraseVi: 'Mô tô phải đang kiểm soát ngõ Bravo; an toàn tiến lên.',
      },
      {
        id: 'std_lead',
        callsign: 'LEAD',
        kind: 'lead',
        nameEn: 'Lead Vehicle',
        nameVi: 'Xe dẫn đoàn chỉ huy',
        x: 340,
        y: 120,
        roleVi: 'Điều tiết nhịp tốc độ toàn đoàn, trực tiếp nhận lệnh chuyển tuyến từ Trung tâm chỉ huy và mở góc phanh mượt.',
        spacingNoteVi: 'Cách EWV 6–8 m',
        radioPhraseEn: 'Lead setting steady pace at 50 km/h; all units hold spacing.',
        radioPhraseVi: 'Xe dẫn đặt tốc độ đều 50 km/h; toàn đoàn giữ cự ly.',
      },
      {
        id: 'std_ewv',
        callsign: 'EW-1',
        kind: 'ewv',
        nameEn: 'Electronic Warfare Van (EWV)',
        nameVi: 'Xe chế áp điện tử',
        x: 340,
        y: 168,
        roleVi: 'Phát sóng bảo vệ điện từ phòng chống kích nổ điều khiển từ xa và cảnh báo sớm tín hiệu điều khiển UAV lạ.',
        spacingNoteVi: 'Cách xe yếu nhân 5–6 m',
        radioPhraseEn: 'EW One active; RF umbrella nominal across primary bands.',
        radioPhraseVi: 'Xe chế áp điện tử đang bật; vùng bảo vệ vô tuyến ổn định.',
      },
      {
        id: 'std_vip',
        callsign: 'PRINCIPAL-1',
        kind: 'vip',
        nameEn: 'Armored VIP Limousine',
        nameVi: 'Xe bọc thép chở yếu nhân',
        x: 340,
        y: 218,
        roleVi: 'Trung tâm đội hình hộ tống; trang bị kính chống đạn, lốp run-flat và hệ thống liên lạc mã hóa trực tiếp.',
        spacingNoteVi: 'Trung tâm được kẹp bảo vệ chặt',
        radioPhraseEn: 'Principal One rolling smoothly, doors locked, ETA five minutes.',
        radioPhraseVi: 'Xe yếu nhân di chuyển êm, cửa đã khóa, dự kiến tới trong 5 phút.',
      },
      {
        id: 'std_follow',
        callsign: 'FOLLOW-1',
        kind: 'follow',
        nameEn: 'Armored Follow-Up SUV',
        nameVi: 'Xe cận vệ bám sát',
        x: 340,
        y: 266,
        roleVi: 'Chở tổ CPO phản ứng nhanh và trang bị khiên chống đạn, cản thép gia cường; sẵn sàng che chắn khi dừng khẩn.',
        spacingNoteVi: 'Bám sát 3–5 m sau xe yếu nhân',
        radioPhraseEn: 'Follow One locked onto Principal rear bumper; team ready to bail out.',
        radioPhraseVi: 'Xe bám sát đã khóa đuôi xe yếu nhân; tổ cận vệ sẵn sàng bung cửa.',
      },
      {
        id: 'std_med',
        callsign: 'MED-1',
        kind: 'medical',
        nameEn: 'Tactical Ambulance',
        nameVi: 'Xe cứu thương đặc chủng',
        x: 245,
        y: 300,
        roleVi: 'Bố trí ngay sau đội hình chính, sẵn sàng cấp cứu chấn thương và di chuyển về bệnh viện gần nhất khi cần.',
        spacingNoteVi: 'Làn dự phòng sát phía sau',
        radioPhraseEn: 'Med One trailing intact with trauma team on active standby.',
        radioPhraseVi: 'Xe y tế bám sát an toàn, tổ cấp cứu luôn trực sẵn sàng.',
      },
      {
        id: 'std_tail',
        callsign: 'TAIL',
        kind: 'tail',
        nameEn: 'Tail Car',
        nameVi: 'Xe khóa đuôi',
        x: 435,
        y: 300,
        roleVi: 'Chặn xe dân sự chen làn hoặc vượt đuôi đoàn, giám sát toàn bộ khoảng trống phía sau cùng các tuyến nhập làn.',
        spacingNoteVi: 'Khóa kín đuôi đoàn 6–8 m',
        radioPhraseEn: 'Tail holding rear screen; no unauthorized vehicles attempting to overtake.',
        radioPhraseVi: 'Xe khóa đuôi giữ chắn sau; không có xe lạ tìm cách vượt.',
      },
    ],
  },
  {
    id: 'high_risk',
    shortLabelVi: 'Rủi ro cao / Cao tốc',
    titleVi: 'Đội hình kẹp bọc 4 phía tốc độ cao (High-Risk Boxing-In)',
    titleEn: 'High-Risk Highway Boxing-In Formation',
    speedRangeVi: '70 – 100 km/h',
    spacingSummaryVi: 'Bọc kín 2 sườn xe yếu nhân, sẵn sàng cơ động đổi làn',
    descriptionVi:
      'Áp dụng khi đoàn di chuyển tốc độ cao trên cao tốc, mật độ xe dày hoặc có cảnh báo nguy cơ từ bên ngoài; hai xe hộ tống và mô tô kẹp sát che chắn sườn xe yếu nhân.',
    laneLabelVi: 'Cao tốc đa làn ↑ (Khép kín 4 góc quanh xe yếu nhân)',
    units: [
      {
        id: 'hr_lead',
        callsign: 'LEAD',
        kind: 'lead',
        nameEn: 'Lead Vehicle',
        nameVi: 'Xe dẫn đường mũi nhọn',
        x: 340,
        y: 66,
        roleVi: 'Dẫn luồng tốc độ cao, phát hiện sớm vật cản từ xa và mở khoảng trống để cả khối hộp đổi làn đồng bộ.',
        spacingNoteVi: 'Cách khối kẹp 8–10 m',
        radioPhraseEn: 'High-risk box set; all flanking units tighten doors and mirror speed.',
        radioPhraseVi: 'Đã lập đội hình hộp rủi ro cao; các xe sườn bám khít đồng tốc.',
      },
      {
        id: 'hr_ewv',
        callsign: 'EW-1',
        kind: 'ewv',
        nameEn: 'Electronic Warfare Van',
        nameVi: 'Xe chế áp điện tử phía trước',
        x: 340,
        y: 120,
        roleVi: 'Duy trì vùng chế áp vô tuyến phía trước xe yếu nhân, quét liên tục dải tần điều khiển UAV/kích nổ.',
        spacingNoteVi: 'Ngay trước xe yếu nhân',
        radioPhraseEn: 'EW One maintaining forward sweep across highway overpasses.',
        radioPhraseVi: 'Xe chế áp đang quét bảo vệ phía trước qua các cầu vượt.',
      },
      {
        id: 'hr_flank_l',
        callsign: 'FLANK-L',
        kind: 'follow',
        nameEn: 'Left Flanking SUV',
        nameVi: 'Xe SUV bọc lót sườn trái',
        x: 205,
        y: 190,
        roleVi: 'Che kín cửa bên trái xe yếu nhân, ngăn xe ở làn trái quan sát trực diện hoặc ép sát sườn đoàn.',
        spacingNoteVi: 'Song song sườn trái 2–3 m',
        radioPhraseEn: 'Flank Left sealed alongside VIP rear door; lane one clear.',
        radioPhraseVi: 'Sườn trái đã kẹp kín ngang cửa sau yếu nhân; làn trái thông thoáng.',
      },
      {
        id: 'hr_vip',
        callsign: 'PRINCIPAL-1',
        kind: 'vip',
        nameEn: 'Armored VIP Limousine',
        nameVi: 'Xe bọc thép yếu nhân (trung tâm hộp)',
        x: 340,
        y: 190,
        roleVi: 'Nằm chính giữa khối bảo vệ 4 phía, được che chắn toàn bộ tầm nhìn và góc áp sát từ hai bên sườn.',
        spacingNoteVi: 'Điểm an toàn nhất trong hộp',
        radioPhraseEn: 'Principal One boxed and secure; maintaining steady 85 km/h.',
        radioPhraseVi: 'Xe yếu nhân đã được bọc kín an toàn; duy trì đều 85 km/h.',
      },
      {
        id: 'hr_flank_r',
        callsign: 'FLANK-R',
        kind: 'cat',
        nameEn: 'Right Flanking CAT SUV',
        nameVi: 'Xe phản công bọc lót sườn phải',
        x: 475,
        y: 190,
        roleVi: 'Che chắn toàn bộ sườn phải (phía làn nhập và đường dẫn), sẵn sàng tăng tốc cản phá mối đe dọa.',
        spacingNoteVi: 'Song song sườn phải 2–3 m',
        radioPhraseEn: 'CAT Right holding off merging traffic at ramp seven.',
        radioPhraseVi: 'Xe phản công phải đang giữ khoảng cách chặn xe nhập làn tại nhánh bảy.',
      },
      {
        id: 'hr_moto_l',
        callsign: 'MOTO-L',
        kind: 'motorcycle',
        nameEn: 'Flanking Outrider (Left)',
        nameVi: 'Mô tô bọc lót trước trái',
        x: 205,
        y: 120,
        roleVi: 'Cảnh báo sớm và đẩy lùi xe làn trái từ phía trước ngang sườn xe Lead.',
        spacingNoteVi: 'Chặn đầu làn trái',
        radioPhraseEn: 'Outrider Left pacing ahead of Flank Left; signaling slow down.',
        radioPhraseVi: 'Mô tô trái dẫn trước xe sườn trái; ra hiệu giảm tốc.',
      },
      {
        id: 'hr_moto_r',
        callsign: 'MOTO-R',
        kind: 'motorcycle',
        nameEn: 'Flanking Outrider (Right)',
        nameVi: 'Mô tô bọc lót trước phải',
        x: 475,
        y: 120,
        roleVi: 'Khóa sớm các nhánh nhập làn từ phía phải để xe dân sự không cắt ngang.',
        spacingNoteVi: 'Chặn đầu làn phải',
        radioPhraseEn: 'Outrider Right covering merge ramp; zero intrusion.',
        radioPhraseVi: 'Mô tô phải chốt nhánh nhập làn; không có xe xen vào.',
      },
      {
        id: 'hr_tail',
        callsign: 'TAIL',
        kind: 'tail',
        nameEn: 'Rear Blocking Vehicle',
        nameVi: 'Xe khóa đuôi toàn đoàn',
        x: 340,
        y: 270,
        roleVi: 'Khóa kín phía sau hộp bọc lót, phối hợp lách làn chặn xe áp sát tốc độ cao.',
        spacingNoteVi: 'Bọc kín 4–6 m sau trung tâm',
        radioPhraseEn: 'Tail tight behind box; all rear mirrors clear.',
        radioPhraseVi: 'Xe khóa đuôi bám kín sau hộp; phía sau thông thoáng.',
      },
    ],
  },
  {
    id: 'roadblock',
    shortLabelVi: 'Khóa làn di động',
    titleVi: 'Đội hình khóa làn di động ngăn vượt đoàn (Rolling Roadblock)',
    titleEn: 'Rolling Roadblock & Anti-Overtake Screen',
    speedRangeVi: '50 – 80 km/h',
    spacingSummaryVi: 'Dàn ngang 2–3 làn sau xe khóa đuôi',
    descriptionVi:
      'Kỹ thuật dùng 2–3 xe hộ tống dàn hàng ngang di động phía sau xe yếu nhân để tạo "bức tường mềm" tốc độ, không cho bất kỳ xe lạ nào tăng tốc vượt lên ngang sườn đoàn.',
    laneLabelVi: 'Chặn xe vượt tốc độ cao từ phía sau ↑',
    showBlockedCar: true,
    units: [
      {
        id: 'rb_lead',
        callsign: 'LEAD',
        kind: 'lead',
        nameEn: 'Lead Vehicle',
        nameVi: 'Xe dẫn đường thoát vùng',
        x: 340,
        y: 52,
        roleVi: 'Kéo tốc độ phần đầu đoàn thoát nhanh khỏi khu vực xe nghi vấn đang bám đuổi.',
        spacingNoteVi: 'Tạo khoảng cách an toàn phía trước',
        radioPhraseEn: 'Lead accelerating smoothly to open margin from trailing traffic.',
        radioPhraseVi: 'Xe dẫn tăng tốc đều để kéo giãn an toàn với dòng xe sau.',
      },
      {
        id: 'rb_vip',
        callsign: 'PRINCIPAL-1',
        kind: 'vip',
        nameEn: 'Armored VIP Limousine',
        nameVi: 'Xe bọc thép yếu nhân',
        x: 340,
        y: 112,
        roleVi: 'Tiếp tục di chuyển thẳng, tuyệt đối không giảm tốc đột ngột khi đội sau đang khóa làn.',
        spacingNoteVi: 'Tách xa xe nghi vấn 30–50 m',
        radioPhraseEn: 'Principal One holding clean center lane; steady forward momentum.',
        radioPhraseVi: 'Xe yếu nhân giữ vững làn giữa thông thoáng; duy trì đà di chuyển.',
      },
      {
        id: 'rb_follow',
        callsign: 'FOLLOW-1',
        kind: 'follow',
        nameEn: 'Close Follow SUV',
        nameVi: 'Xe bám sát trung tâm',
        x: 340,
        y: 164,
        roleVi: 'Duy trì kết nối trực tiếp với xe yếu nhân để sẵn sàng tách đoàn nếu bức tường sau bị chọc thủng.',
        spacingNoteVi: 'Bám sát 3–4 m',
        radioPhraseEn: 'Follow One staying attached to Principal One while screen engages.',
        radioPhraseVi: 'Xe bám sát tiếp tục gắn với yếu nhân khi màn chắn phía sau hoạt động.',
      },
      {
        id: 'rb_wall_l',
        callsign: 'SCREEN-L',
        kind: 'cat',
        nameEn: 'Blocking SUV (Left Lane)',
        nameVi: 'Xe khóa làn trái',
        x: 200,
        y: 230,
        roleVi: 'Bật đèn chớp cảnh báo, giữ tốc độ thấp hơn một nhịp ở làn trái để bịt khe vượt trái.',
        spacingNoteVi: 'Dàn ngang làn trái',
        radioPhraseEn: 'Screen Left occupying lane one; blocking fast approach smoothly.',
        radioPhraseVi: 'Xe khóa trái đã chiếm làn một; cản mượt xe chạy nhanh.',
      },
      {
        id: 'rb_wall_c',
        callsign: 'TAIL',
        kind: 'tail',
        nameEn: 'Blocking Center Tail Car',
        nameVi: 'Xe khóa làn giữa',
        x: 340,
        y: 230,
        roleVi: 'Điều phối đồng bộ tốc độ cả 3 xe chắn ngang theo lệnh Lead/Command.',
        spacingNoteVi: 'Trục giữa hàng chắn',
        radioPhraseEn: 'Rolling roadblock established across all three lanes; holding buffer.',
        radioPhraseVi: 'Đã lập khóa làn di động cả ba làn; đang giữ vùng đệm an toàn.',
      },
      {
        id: 'rb_wall_r',
        callsign: 'SCREEN-R',
        kind: 'ewv',
        nameEn: 'Blocking Vehicle (Right Lane)',
        nameVi: 'Xe khóa làn phải',
        x: 480,
        y: 230,
        roleVi: 'Bịt kín làn phải và mép vai đường, không cho xe nghi vấn lách phải áp sát.',
        spacingNoteVi: 'Dàn ngang làn phải',
        radioPhraseEn: 'Screen Right sealing outer shoulder; vehicle dropping back.',
        radioPhraseVi: 'Xe khóa phải bịt kín vai đường; xe lạ đã giảm tốc lùi lại.',
      },
    ],
  },
  {
    id: 'curbside',
    shortLabelVi: 'Đón / xuống xe sát lề',
    titleVi: 'Đội hình dừng đón & xuống xe sát lề (Curbside Embussing / Debussing)',
    titleEn: 'Curbside Arrival & Embussing/Debussing Shield',
    speedRangeVi: '0 – 10 km/h (Dừng chốt)',
    spacingSummaryVi: 'Xe VIP áp sát thảm đỏ/cửa sạch an ninh; xe sau che chéo góc mù',
    descriptionVi:
      'Khoảnh khắc nhạy cảm nhất của cả nhiệm vụ là khi yếu nhân bước lên hoặc xuống xe. Các xe phải khóa góc chéo ngăn dòng xe đi qua sườn ngoài và ép sát xe VIP với hành lang sạch.',
    laneLabelVi: 'Sát lề cổng chính / Hành lang sạch an ninh bên phải →',
    showCurb: true,
    units: [
      {
        id: 'cb_moto_f',
        callsign: 'MOTO-F',
        kind: 'motorcycle',
        nameEn: 'Front Perimeter Outrider',
        nameVi: 'Mô tô chốt chặn phía trước',
        x: 440,
        y: 66,
        angle: -20,
        roleVi: 'Dừng chếch chắn luồng phương tiện hoặc người đi bộ tràn từ phía trước về cửa xe yếu nhân.',
        spacingNoteVi: 'Cách đầu xe VIP 8–10 m',
        radioPhraseEn: 'Front outrider locking north curb line; path to red carpet sterile.',
        radioPhraseVi: 'Mô tô trước khóa vạch lề Bắc; lối lên thảm đỏ an toàn.',
      },
      {
        id: 'cb_lead',
        callsign: 'LEAD',
        kind: 'lead',
        nameEn: 'Lead Blocking Car',
        nameVi: 'Xe dẫn chốt đầu góc ngoài',
        x: 365,
        y: 102,
        angle: -18,
        roleVi: 'Đỗ hơi chéo hướng ra ngoài để tạo góc phanh chắn trước và mở lối chạy thẳng ngay khi lên xe xong.',
        spacingNoteVi: 'Che chéo góc trước trái',
        radioPhraseEn: 'Lead angled forward for instant departure; front corridor clear.',
        radioPhraseVi: 'Xe dẫn đỗ chếch sẵn sàng xuất phát ngay; phía trước thông thoáng.',
      },
      {
        id: 'cb_vip',
        callsign: 'PRINCIPAL-1',
        kind: 'vip',
        nameEn: 'Armored VIP Limousine',
        nameVi: 'Xe bọc thép đỗ sát cửa sạch',
        x: 465,
        y: 178,
        roleVi: 'Đỗ sát lề cách cửa vào tòa nhà tối đa 1–2 m để rút ngắn thời gian yếu nhân hở người ngoài trời.',
        spacingNoteVi: 'Sát lề thảm đỏ 0.5–1 m',
        radioPhraseEn: 'Principal One curb-flush at Portico A; debussing on your signal.',
        radioPhraseVi: 'Xe yếu nhân đã áp sát lề Cổng A; xuống xe theo hiệu lệnh.',
      },
      {
        id: 'cb_follow',
        callsign: 'FOLLOW-1',
        kind: 'follow',
        nameEn: 'Angled Rear Shield SUV',
        nameVi: 'Xe cận vệ khóa chéo sườn sau',
        x: 340,
        y: 238,
        angle: 28,
        roleVi: 'Đỗ chéo góc 25–30° tạo lá chắn thép ngăn hoàn toàn luồng xe từ phía sau lao tới cửa sau yếu nhân.',
        spacingNoteVi: 'Che kín góc sau trái xe VIP',
        radioPhraseEn: 'Follow One angled at 30 degrees; doors popped, forming rear shield.',
        radioPhraseVi: 'Xe bám sát đỗ chéo 30 độ; đã bung cửa tạo lá chắn sau.',
      },
      {
        id: 'cb_tail',
        callsign: 'TAIL',
        kind: 'tail',
        nameEn: 'Rear Traffic Cutoff Car',
        nameVi: 'Xe khóa đuôi cắt luồng ngoài',
        x: 245,
        y: 288,
        angle: 15,
        roleVi: 'Khóa kín làn xe phía ngoài để đảm bảo không phương tiện nào đi ngang qua trong lúc mở cửa xe.',
        spacingNoteVi: 'Chặn luồng ngoài xa 10 m',
        radioPhraseEn: 'Tail blocking outside lane completely until doors close.',
        radioPhraseVi: 'Xe khóa đuôi bịt kín làn ngoài cho tới khi đóng hết cửa.',
      },
    ],
  },
];

export const ESCORT_MANEUVERS: EscortManeuverItem[] = [
  {
    id: 'mnv_pinning',
    code: 'M-01',
    titleVi: 'Bọc lót & Khóa nút giao (Intersection Pinning)',
    titleEn: 'Intersection Blocking & Pinning',
    goalVi: 'Ngăn xe dân sự cắt ngang từ đường nhánh khi đoàn xe yếu nhân đi qua ngã ba/ngã tư.',
    stepsVi: [
      'Xe mô tô dẫn đường hoặc xe Pilot lao lên trước, dừng chắn chéo ngay đầu nhánh đường giao cắt.',
      'Bật đèn chớp và ra tín hiệu tay rõ ràng yêu cầu toàn bộ xe nhánh dừng hẳn sau vạch.',
      'Chỉ rút xe chặn khi Tail Car (xe khóa đuôi) đã lướt qua khỏi nút giao hoàn toàn.',
    ],
    safetyNoteVi: 'Luôn phối hợp cùng CSGT địa phương và không bao giờ rời nút giao trước khi Tail Car xác nhận "Cleared".',
    commandEn: 'Outriders, pin Intersection Bravo on both flanks until Tail Car calls clear.',
    commandVi: 'Các mô tô, khóa chặt hai nhánh Nút giao Bravo cho tới khi xe khóa đuôi báo đã qua.',
    diagramType: 'pinning',
  },
  {
    id: 'mnv_boxing',
    code: 'M-02',
    titleVi: 'Kẹp bọc kín 4 phía (Boxing-In Maneuver)',
    titleEn: 'Protective Boxing-In Maneuver',
    goalVi: 'Cô lập hoàn toàn xe yếu nhân khỏi tầm áp sát hoặc quan sát trực diện khi đi qua đoạn nguy cơ cao.',
    stepsVi: [
      'Xe dẫn (Lead/EWV) khóa phía trước, xe bám sát (Follow/Tail) khóa phía sau cự ly ngắn 3–5 m.',
      'Hai xe SUV bọc lót kéo lên song song sát hai bên cửa sau xe yếu nhân.',
      'Toàn khối 4–5 xe giữ đồng tốc, chuyển làn đồng loạt theo hiệu lệnh duy nhất của Lead.',
    ],
    safetyNoteVi: 'Tài xế hai xe sườn phải luôn quan sát gương chiếu hậu để chừa khoảng trống đánh lái khẩn cho xe yếu nhân.',
    commandEn: 'Tighten boxing-in maneuver around Principal One; mirror speed and hold lanes.',
    commandVi: 'Siết chặt đội hình kẹp bọc quanh xe yếu nhân; đồng tốc và giữ vững làn.',
    diagramType: 'boxing',
  },
  {
    id: 'mnv_roadblock',
    code: 'M-03',
    titleVi: 'Khóa làn di động (Rolling Roadblock)',
    titleEn: 'Rolling Roadblock Screen',
    goalVi: 'Ngăn xe lạ tăng tốc vượt lên áp sát sườn đoàn xe trên cao tốc hoặc đại lộ rộng.',
    stepsVi: [
      'Lead tăng tốc nhẹ kéo phần đầu đoàn và xe yếu nhân tách xa phía trước.',
      'Hai đến ba xe hộ tống phía sau dàn hàng ngang chiếm kín các làn có thể vượt.',
      'Từ từ duy trì vùng đệm an toàn cho đến khi xe lạ giảm tốc rẽ hoặc CSGT xử lý.',
    ],
    safetyNoteVi: 'Không phanh gấp đột ngột gây tai nạn dồn toa; giảm nhịp mượt và giữ đèn cảnh báo sáng liên tục.',
    commandEn: 'Deploy rolling roadblock across lanes one to three; hold rear buffer at 50 meters.',
    commandVi: 'Triển khai khóa làn di động từ làn một đến làn ba; giữ vùng đệm sau 50 mét.',
    diagramType: 'roadblock',
  },
  {
    id: 'mnv_lane_shield',
    code: 'M-04',
    titleVi: 'Chắn sườn khi đổi làn (Lane Shielding Shift)',
    titleEn: 'Coordinated Lane-Change Shielding',
    goalVi: 'Đưa xe yếu nhân chuyển làn an toàn qua chướng ngại vật mà không hở cửa sau.',
    stepsVi: [
      'Xe Tail hoặc xe Follow đánh lái trước sang làn mục tiêu để chiếm và khóa khoảng trống.',
      'Chỉ sau khi nghe báo "Lane locked", xe yếu nhân mới chuyển sang làn đó.',
      'Xe Lead và mô tô đồng bộ khép lại đội hình trên làn mới.',
    ],
    safetyNoteVi: 'Quy tắc vàng: xe bảo vệ chiếm làn trước → xe yếu nhân chuyển làn sau.',
    commandEn: 'Follow One, take left lane first and lock it—Principal shifting left on your call.',
    commandVi: 'Xe bám sát, chiếm và khóa làn trái trước—xe yếu nhân sang trái ngay khi anh báo.',
    diagramType: 'lane_shield',
  },
  {
    id: 'mnv_evasive',
    code: 'M-05',
    titleVi: 'Tách đoàn thoát hiểm (Break-Out Extraction)',
    titleEn: 'Evasive Break-Out & Extraction',
    goalVi: 'Rút nhanh xe yếu nhân khỏi điểm nghẽn, tai nạn hoặc tình huống đe dọa bất ngờ.',
    stepsVi: [
      'Xe Lead/Follow dùng cản thép (ram bar) đẩy mở hoặc chặn hướng nguy hiểm.',
      'Xe yếu nhân đạp ga tách theo hướng thoát dự phòng đã khảo sát (Primary/Alternate Egress).',
      'Đội CAT và Tail ở lại khóa hướng đe dọa rồi bám nối tuyến sau khi an toàn.',
    ],
    safetyNoteVi: 'Luôn duy trì tối thiểu nửa thân xe khoảng hở trước mặt để đánh lái thoát khi dừng đèn.',
    commandEn: 'Contact right! Break-out left onto Alternate Route B—CAT hold and screen rear.',
    commandVi: 'Có đe dọa bên phải! Tách đoàn rẽ trái sang Tuyến dự phòng B—đội phản công chặn sau.',
    diagramType: 'evasive',
  },
  {
    id: 'mnv_cross_deck',
    code: 'M-06',
    titleVi: 'Đổi xe khẩn cấp khi xe yếu nhân gặp sự cố (Cross-Deck Transfer)',
    titleEn: 'Emergency Vehicle Transfer (Cross-Deck)',
    goalVi: 'Chuyển yếu nhân từ xe bị hỏng sang xe dự phòng trong dưới 10 giây mà không bị lộ.',
    stepsVi: [
      'Xe Follow/dự phòng tiến áp sát song song cửa khuất của xe yếu nhân tạo thành hành lang thép kín.',
      'Các CPO bước xuống lập tức dựng lá chắn thân người và khiên/cặp chống đạn bịt hai đầu.',
      'Đưa yếu nhân chuyển thẳng sang xe dự phòng, đóng chốt cửa và lăn bánh ngay lập tức.',
    ],
    safetyNoteVi: 'Thực hiện thao luyện lặp lại thường xuyên (dry run) để mỗi vị trí thuộc nằm lòng hướng che chắn.',
    commandEn: 'Principal One disabled—execute cross-deck transfer to Follow One now; shields up!',
    commandVi: 'Xe yếu nhân gặp sự cố—chuyển xe khẩn cấp sang xe Follow One ngay; dựng khiên!',
    diagramType: 'cross_deck',
  },
];

export const EMERGENCY_RADIO_COMMANDS: EmergencyRadioCommand[] = [
  // Spacing & Launch
  {
    id: 'rc_01',
    category: 'spacing',
    categoryLabelVi: 'Khởi hành & Cự ly',
    urgency: 'normal',
    situationVi: 'Phát lệnh đoàn xe lăn bánh rời địa điểm.',
    commandEn: 'All units, motorcade rolling. Primary route green, ETA twelve minutes.',
    commandVi: 'Toàn đoàn, xuất phát lăn bánh. Tuyến chính thông suốt, dự kiến đến trong 12 phút.',
    readbackEn: 'Copy. All vehicles rolling and accounted for.',
    readbackVi: 'Đã rõ. Toàn bộ xe đã lăn bánh đủ quân số.',
  },
  {
    id: 'rc_02',
    category: 'spacing',
    categoryLabelVi: 'Khởi hành & Cự ly',
    urgency: 'normal',
    situationVi: 'Xe phía sau bị tụt cự ly khi qua đèn giao thông.',
    commandEn: 'Follow One, close the gap immediately—hold five meters behind Principal One.',
    commandVi: 'Xe bám sát, thu hẹp khoảng cách ngay—giữ 5 mét sau xe yếu nhân.',
    readbackEn: 'Closing gap now. Holding tight five-meter spacing.',
    readbackVi: 'Đang thu hẹp khoảng cách ngay. Đã giữ chặt 5 mét.',
  },
  {
    id: 'rc_03',
    category: 'spacing',
    categoryLabelVi: 'Khởi hành & Cự ly',
    urgency: 'normal',
    situationVi: 'Điều chỉnh tốc độ đồng đều khi vào khu vực đông dân cư.',
    commandEn: 'Speed down to forty; pedestrian crowd building on the right curb.',
    commandVi: 'Giảm tốc xuống 40; đám đông người đi bộ đang tăng sát lề phải.',
    readbackEn: 'Copy forty. Flanking units tightening watch on right curb.',
    readbackVi: 'Rõ 40. Các xe sườn tăng cường quan sát lề phải.',
  },

  // Hazard alerts
  {
    id: 'rc_04',
    category: 'hazard',
    categoryLabelVi: 'Cảnh báo cản trở',
    urgency: 'caution',
    situationVi: 'Phát hiện xe dân sự cố chen vào sườn đoàn.',
    commandEn: 'Caution: dark sedan attempting to merge right flank between EW One and Principal One.',
    commandVi: 'Cảnh báo: xe sedan tối màu cố chen sườn phải giữa xe chế áp và xe yếu nhân.',
    readbackEn: 'Copy. Outrider Right signaling back; Follow One sealing right gap.',
    readbackVi: 'Đã rõ. Mô tô phải ra hiệu lùi; xe bám sát bịt khe phải.',
  },
  {
    id: 'rc_05',
    category: 'hazard',
    categoryLabelVi: 'Cảnh báo cản trở',
    urgency: 'caution',
    situationVi: 'Phát hiện vật cản hoặc xe tai nạn phía trước trên làn chính.',
    commandEn: 'Hazard ahead! Stalled truck blocking lane two at overpass marker four—shift left.',
    commandVi: 'Vật cản phía trước! Xe tải hỏng chắn làn hai tại cầu vượt mốc bốn—chuyển sang trái.',
    readbackEn: 'Left lane locked by Lead; convoy transitioning smoothly left.',
    readbackVi: 'Xe dẫn đã khóa làn trái; cả đoàn chuyển mượt sang trái.',
  },
  {
    id: 'rc_06',
    category: 'hazard',
    categoryLabelVi: 'Cảnh báo cản trở',
    urgency: 'caution',
    situationVi: 'Cảnh báo có người đứng khả nghi trên cầu vượt nhìn xuống tuyến xe.',
    commandEn: 'Eyes up! Two individuals holding large bags on Pedestrian Bridge Three—alert overpass unit.',
    commandVi: 'Chú ý phía trên! Hai người cầm túi lớn trên Cầu vượt đi bộ số Ba—báo tổ chốt cầu.',
    readbackEn: 'Copy. Bridge Three unit checking immediately; Lead holding brisk pace.',
    readbackVi: 'Đã rõ. Tổ Cầu số Ba kiểm tra ngay; xe dẫn giữ nhịp nhanh.',
  },

  // Reroute & Formation changes
  {
    id: 'rc_07',
    category: 'reroute',
    categoryLabelVi: 'Chuyển tuyến / Đội hình',
    urgency: 'caution',
    situationVi: 'Chuyển khẩn sang tuyến dự phòng do tắc đường đột xuất.',
    commandEn: 'Primary route compromised at Junction Six. Abort straight—take Alternate Route Bravo right now.',
    commandVi: 'Tuyến chính bị nghẽn tại Nút giao Sáu. Hủy đi thẳng—rẽ sang Tuyến dự phòng Bravo ngay.',
    readbackEn: 'Confirm Alternate Route Bravo. Traffic police locking next right turn.',
    readbackVi: 'Xác nhận Tuyến dự phòng Bravo. CSGT đang chốt ngay ngã rẽ phải kế tiếp.',
  },
  {
    id: 'rc_08',
    category: 'reroute',
    categoryLabelVi: 'Chuyển tuyến / Đội hình',
    urgency: 'caution',
    situationVi: 'Chuyển từ đội hình nghi lễ sang đội hình kẹp bọc tốc độ cao.',
    commandEn: 'Entering highway—shift immediately to high-risk boxing-in formation around Principal One.',
    commandVi: 'Vào cao tốc—chuyển ngay sang đội hình kẹp bọc rủi ro cao quanh xe yếu nhân.',
    readbackEn: 'Flank Left and CAT Right in position. Principal boxed at 85.',
    readbackVi: 'Sườn trái và xe phản công phải đã vào vị trí. Đã bọc kín ở 85 km/h.',
  },
  {
    id: 'rc_09',
    category: 'reroute',
    categoryLabelVi: 'Chuyển tuyến / Đội hình',
    urgency: 'normal',
    situationVi: 'Lập khóa làn di động ngăn xe vượt từ phía sau.',
    commandEn: 'Tail and rear escorts, establish a rolling roadblock across all three lanes.',
    commandVi: 'Xe khóa đuôi và các xe hộ tống sau, lập khóa làn di động cả ba làn.',
    readbackEn: 'Rolling roadblock set; holding fifty-meter rear buffer.',
    readbackVi: 'Đã lập khóa làn di động; giữ vùng đệm sau 50 mét.',
  },

  // Critical Emergency Commands
  {
    id: 'rc_10',
    category: 'emergency',
    categoryLabelVi: 'Báo động khẩn / Rút lui',
    urgency: 'critical',
    situationVi: 'Xe yếu nhân bị áp sát hoặc xuất hiện đe dọa trực tiếp bên sườn.',
    commandEn: 'Code Red! Threat on right flank—evasive break-out left, accelerate to safe haven!',
    commandVi: 'Báo động đỏ! Đe dọa sườn phải—tách đoàn rẽ trái, tăng tốc về điểm trú ẩn an toàn!',
    readbackEn: 'Principal breaking left! CAT screening right flank now!',
    readbackVi: 'Xe yếu nhân tách trái! Đội phản công đang chắn sườn phải!',
  },
  {
    id: 'rc_11',
    category: 'emergency',
    categoryLabelVi: 'Báo động khẩn / Rút lui',
    urgency: 'critical',
    situationVi: 'Xe yếu nhân bị nổ lốp hoặc hỏng máy giữa đường.',
    commandEn: 'Principal One disabled! Execute cross-deck transfer to Follow One—shields up, lock perimeter!',
    commandVi: 'Xe yếu nhân gặp sự cố! Chuyển xe khẩn cấp sang xe Follow One—dựng khiên, khóa vành đai!',
    readbackEn: 'Transfer door flush! Shields deployed, VIP shifting into Follow One.',
    readbackVi: 'Cửa chuyển đã áp sát! Khiên đã bung, yếu nhân đang sang xe Follow One.',
  },
  {
    id: 'rc_12',
    category: 'emergency',
    categoryLabelVi: 'Báo động khẩn / Rút lui',
    urgency: 'critical',
    situationVi: 'Yêu cầu mở hành lang y tế khẩn cấp về bệnh viện chấn thương.',
    commandEn: 'Medical emergency! Clear direct corridor to Trauma Hospital One—Med One move up!',
    commandVi: 'Cấp cứu y tế! Mở thẳng hành lang tới Bệnh viện Chấn thương Một—xe y tế tiến lên!',
    readbackEn: 'Hospital alerted. Traffic police clearing express lane, ETA four minutes.',
    readbackVi: 'Đã báo bệnh viện. CSGT mở làn nhanh, dự kiến 4 phút tới nơi.',
  },
];

export const UNIT_VOCABULARY: Record<MotorcadeUnitKind, MotorcadeVocabTerm[]> = {
  pilot: [
    {
      word: 'Pilot / Sweep Car',
      ipa: '/ˈpaɪlət / swiːp kɑːr/',
      pos: 'noun',
      meaningVi: 'xe mở đường / xe rà tuyến đi trước',
      exampleEn: 'The pilot car departed ninety seconds ahead to verify every intersection.',
      exampleVi: 'Xe mở đường xuất phát trước 90 giây để kiểm tra từng nút giao.',
    },
    {
      word: 'Route Reconnaissance',
      ipa: '/ruːt rɪˈkɒnɪsəns/',
      pos: 'noun',
      meaningVi: 'trinh sát / khảo sát tuyến đường',
      exampleEn: 'Complete route reconnaissance before confirming the final motorcade schedule.',
      exampleVi: 'Hoàn tất khảo sát tuyến đường trước khi chốt lịch trình đoàn xe.',
    },
    {
      word: 'Road Hazard',
      ipa: '/rəʊd ˈhæzərd/',
      pos: 'noun',
      meaningVi: 'chướng ngại vật / mối nguy trên mặt đường',
      exampleEn: 'Pilot One flagged a road hazard blocking lane two near the bridge.',
      exampleVi: 'Xe mở đường báo có chướng ngại vật chắn làn hai gần chân cầu.',
    },
    {
      word: 'Clearance Check',
      ipa: '/ˈklɪərəns tʃek/',
      pos: 'noun',
      meaningVi: 'kiểm tra thông tuyến / độ thông thoáng',
      exampleEn: 'Overpass clearance check passed with zero traffic delays.',
      exampleVi: 'Kiểm tra thông thoáng cầu vượt đạt yêu cầu, không ùn tắc.',
    },
  ],
  motorcycle: [
    {
      word: 'Outrider Escort',
      ipa: '/ˈaʊtraɪdər ˈeskɔːrt/',
      pos: 'noun',
      meaningVi: 'mô tô hộ tống dẫn đường',
      exampleEn: 'Two outrider escorts formed a ceremonial V-shape ahead of the lead sedan.',
      exampleVi: 'Hai mô tô dẫn đường xếp đội hình chữ V nghi lễ phía trước xe dẫn đoàn.',
    },
    {
      word: 'Intersection Pinning',
      ipa: '/ˌɪntərˈsekʃn ˈpɪnɪŋ/',
      pos: 'noun',
      meaningVi: 'khóa chặn nút giao khi đoàn xe đi qua',
      exampleEn: 'Outriders handle intersection pinning until the tail car calls clear.',
      exampleVi: 'Mô tô dẫn đường đảm nhiệm khóa nút giao đến khi xe khóa đuôi báo đã qua.',
    },
    {
      word: 'Traffic Yield',
      ipa: '/ˈtræfɪk jiːld/',
      pos: 'phrase',
      meaningVi: 'nhường đường ưu tiên cho đoàn xe',
      exampleEn: 'Signal civilian drivers to yield smoothly toward the outer curb.',
      exampleVi: 'Ra hiệu cho tài xế dân sự nhường đường gọn sang lề ngoài.',
    },
    {
      word: 'Side Alley Cover',
      ipa: '/saɪd ˈæli ˈkʌvər/',
      pos: 'noun',
      meaningVi: 'che chắn / giám sát ngõ nhánh hai bên',
      exampleEn: 'Outrider Right maintained side alley cover throughout the narrow avenue.',
      exampleVi: 'Mô tô phải luôn che chắn các ngõ nhánh dọc tuyến phố hẹp.',
    },
  ],
  lead: [
    {
      word: 'Lead Vehicle',
      ipa: '/liːd ˈviːɪkl/',
      pos: 'noun',
      meaningVi: 'xe dẫn đoàn chỉ huy',
      exampleEn: 'The lead vehicle dictates convoy speed and smooth braking points.',
      exampleVi: 'Xe dẫn đoàn điều tiết tốc độ toàn đoàn và các điểm phanh mượt.',
    },
    {
      word: 'Pace Control',
      ipa: '/peɪs kənˈtrəʊl/',
      pos: 'noun',
      meaningVi: 'kiểm soát nhịp tốc độ đoàn xe',
      exampleEn: 'Maintain disciplined pace control so trailing escorts never split apart.',
      exampleVi: 'Giữ nhịp tốc độ kỷ luật để các xe hộ tống sau không bị tách đoàn.',
    },
    {
      word: 'Alternate Route',
      ipa: '/ˈɔːltərnət ruːt/',
      pos: 'noun',
      meaningVi: 'tuyến đường dự phòng khi có sự cố',
      exampleEn: 'Lead called an immediate switch to the alternate route after traffic stalled.',
      exampleVi: 'Xe dẫn lệnh chuyển ngay sang tuyến dự phòng khi giao thông bị ùn.',
    },
    {
      word: 'Motorcade Commander',
      ipa: '/ˈməʊtərkeɪd kəˈmɑːndər/',
      pos: 'noun',
      meaningVi: 'chỉ huy đoàn xe hộ tống',
      exampleEn: 'The motorcade commander rides in the front passenger seat of Lead.',
      exampleVi: 'Chỉ huy đoàn xe ngồi ở ghế phụ phía trước của xe dẫn đoàn.',
    },
  ],
  ewv: [
    {
      word: 'Electronic Warfare Van (EWV)',
      ipa: '/ɪˌlekˈtrɒnɪk ˈwɔːrfeər væn/',
      pos: 'noun',
      meaningVi: 'xe chế áp điện tử / bảo vệ sóng vô tuyến',
      exampleEn: 'The electronic warfare van travels directly ahead of the armored limousine.',
      exampleVi: 'Xe chế áp điện tử di chuyển ngay phía trước xe bọc thép yếu nhân.',
    },
    {
      word: 'RF Jamming Dome',
      ipa: '/ˌɑːr ˈef ˈdʒæmɪŋ dəʊm/',
      pos: 'noun',
      meaningVi: 'vùng / vòm chế áp tần số vô tuyến',
      exampleEn: 'Keep the RF jamming dome active around highway overpasses and tunnels.',
      exampleVi: 'Duy trì vòm chế áp vô tuyến khi đi qua cầu vượt và hầm đường bộ.',
    },
    {
      word: 'Counter-UAV System',
      ipa: '/ˈkaʊntər juː eɪ viː ˈsɪstəm/',
      pos: 'noun',
      meaningVi: 'hệ thống phòng chống thiết bị bay không người lái (drone)',
      exampleEn: 'The onboard counter-UAV system detected an unauthorized drone signature.',
      exampleVi: 'Hệ thống chống UAV trên xe đã phát hiện tín hiệu drone trái phép.',
    },
    {
      word: 'Remote Detonation',
      ipa: '/rɪˈməʊt ˌdetəˈneɪʃn/',
      pos: 'noun',
      meaningVi: 'kích nổ điều khiển từ xa',
      exampleEn: 'Protective jamming prevents remote detonation threats along the route.',
      exampleVi: 'Gây nhiễu bảo vệ giúp vô hiệu hóa nguy cơ kích nổ từ xa dọc tuyến.',
    },
  ],
  vip: [
    {
      word: 'Armored Limousine',
      ipa: '/ˈɑːrmərd ˈlɪməziːn/',
      pos: 'noun',
      meaningVi: 'xe bọc thép chở yếu nhân (chính)',
      exampleEn: 'The Principal rides in the armored limousine at the center of the convoy.',
      exampleVi: 'Yếu nhân di chuyển trong xe bọc thép ở vị trí trung tâm đoàn xe.',
    },
    {
      word: 'Ballistic Glass',
      ipa: '/bəˈlɪstɪk ɡlɑːs/',
      pos: 'noun',
      meaningVi: 'kính chống đạn nhiều lớp',
      exampleEn: 'Inspect the ballistic glass seals before every high-level departure.',
      exampleVi: 'Kiểm tra độ kín của kính chống đạn trước mỗi chuyến xuất phát cấp cao.',
    },
    {
      word: 'Run-Flat Tire',
      ipa: '/rʌn flæt ˈtaɪər/',
      pos: 'noun',
      meaningVi: 'lốp xe chạy được khi bị thủng / mất hơi',
      exampleEn: 'Run-flat tires allow the vehicle to evacuate even after puncture damage.',
      exampleVi: 'Lốp run-flat cho phép xe tiếp tục rút thoát ngay cả khi bị thủng.',
    },
    {
      word: 'Safe Haven',
      ipa: '/seɪf ˈheɪvn/',
      pos: 'noun',
      meaningVi: 'điểm trú ẩn an toàn được chuẩn bị trước',
      exampleEn: 'In an emergency, evacuate the armored limousine to the nearest safe haven.',
      exampleVi: 'Khi khẩn cấp, đưa xe bọc thép rút về điểm trú ẩn an toàn gần nhất.',
    },
  ],
  follow: [
    {
      word: 'Follow-Up Vehicle',
      ipa: '/ˈfɒləʊ ʌp ˈviːɪkl/',
      pos: 'noun',
      meaningVi: 'xe cận vệ bám sát ngay sau yếu nhân',
      exampleEn: 'The follow-up vehicle stays three to five meters behind the VIP car.',
      exampleVi: 'Xe cận vệ bám sát duy trì cự ly 3–5 mét sau xe yếu nhân.',
    },
    {
      word: 'Close Protection Officer (CPO)',
      ipa: '/kləʊs prəˈtekʃn ˈɒfɪsər/',
      pos: 'noun',
      meaningVi: 'sĩ quan cảnh vệ bảo vệ tiếp cận',
      exampleEn: 'CPOs bail out swiftly from the follow-up SUV to form a body shield.',
      exampleVi: 'Các sĩ quan cận vệ bung cửa nhanh từ xe bám sát để tạo lá chắn thân người.',
    },
    {
      word: 'Embussing / Debussing',
      ipa: '/ɪmˈbʌsɪŋ / diːˈbʌsɪŋ/',
      pos: 'noun',
      meaningVi: 'quy trình yếu nhân lên xe / xuống xe',
      exampleEn: 'Hold the rear angled shield tightly during curbside debussing.',
      exampleVi: 'Giữ chặt góc xe chắn phía sau trong suốt lúc yếu nhân xuống xe sát lề.',
    },
    {
      word: 'Cross-Deck Transfer',
      ipa: '/krɒs dek ˈtrænsfɜːr/',
      pos: 'noun',
      meaningVi: 'chuyển yếu nhân khẩn cấp sang xe dự phòng',
      exampleEn: 'Rehearse a cross-deck transfer in under ten seconds using ballistic shields.',
      exampleVi: 'Thao luyện đổi xe khẩn cấp trong dưới 10 giây kết hợp khiên chống đạn.',
    },
  ],
  cat: [
    {
      word: 'Counter-Assault Team (CAT)',
      ipa: '/ˈkaʊntər əˈsɔːlt tiːm/',
      pos: 'noun',
      meaningVi: 'tổ / xe phản công cơ động đặc nhiệm',
      exampleEn: 'The counter-assault team flanks the right side during highway transit.',
      exampleVi: 'Xe phản công cơ động bọc lót bên sườn phải khi đoàn chạy trên cao tốc.',
    },
    {
      word: 'Ram Bar / Push Bumper',
      ipa: '/ræm bɑːr / pʊʃ ˈbʌmpər/',
      pos: 'noun',
      meaningVi: 'cản thép gia cường đẩy / chắn chướng ngại vật',
      exampleEn: 'Tactical SUVs carry a reinforced ram bar to clear blocked escape lanes.',
      exampleVi: 'Xe SUV tác chiến lắp cản thép gia cường để mở lối thoát bị chặn.',
    },
    {
      word: 'Boxing-In Maneuver',
      ipa: '/ˈbɒksɪŋ ɪn məˈnuːvər/',
      pos: 'noun',
      meaningVi: 'đội hình / kỹ thuật kẹp bọc kín 4 phía',
      exampleEn: 'Execute the boxing-in maneuver as traffic density rises on the expressway.',
      exampleVi: 'Thực hiện đội hình kẹp bọc 4 phía khi mật độ xe trên cao tốc tăng cao.',
    },
    {
      word: 'Flank Screen',
      ipa: '/flæŋk skriːn/',
      pos: 'noun',
      meaningVi: 'màn chắn bảo vệ sườn xe yếu nhân',
      exampleEn: 'CAT Right held a tight flank screen across the busy merge ramp.',
      exampleVi: 'Xe phản công phải giữ chặt màn chắn sườn qua nhánh nhập làn đông xe.',
    },
  ],
  medical: [
    {
      word: 'Tactical Ambulance',
      ipa: '/ˈtæktɪkl ˈæmbjələns/',
      pos: 'noun',
      meaningVi: 'xe cứu thương đặc chủng đi cùng đoàn',
      exampleEn: 'A tactical ambulance trails the convoy on every official state visit.',
      exampleVi: 'Xe cứu thương đặc chủng luôn bám theo đoàn trong mỗi chuyến công tác cấp nhà nước.',
    },
    {
      word: 'Trauma Kit',
      ipa: '/ˈtrɔːmə kɪt/',
      pos: 'noun',
      meaningVi: 'bộ dụng cụ cấp cứu chấn thương',
      exampleEn: 'Verify oxygen tanks and the trauma kit before lining up the motorcade.',
      exampleVi: 'Kiểm tra bình oxy và bộ cấp cứu chấn thương trước khi xếp đội hình xe.',
    },
    {
      word: 'Medical Evacuation (MEDEVAC)',
      ipa: '/ˈmedɪvæk/',
      pos: 'noun',
      meaningVi: 'di chuyển / sơ tán y tế khẩn cấp',
      exampleEn: 'The nearest Level-1 trauma center is pre-alerted for rapid MEDEVAC.',
      exampleVi: 'Bệnh viện chấn thương gần nhất được báo trước để sẵn sàng tiếp nhận cấp cứu.',
    },
    {
      word: 'Standby Paramedic',
      ipa: '/ˈstændbaɪ ˌpærəˈmedɪk/',
      pos: 'noun',
      meaningVi: 'nhân viên cấp cứu y tế trực sẵn sàng',
      exampleEn: 'Two standby paramedics remain connected to the command radio channel.',
      exampleVi: 'Hai nhân viên cấp cứu luôn giữ kết nối trên kênh bộ đàm chỉ huy.',
    },
  ],
  tail: [
    {
      word: 'Tail Car',
      ipa: '/teɪl kɑːr/',
      pos: 'noun',
      meaningVi: 'xe khóa đuôi toàn đoàn',
      exampleEn: 'The tail car confirms when the entire convoy has cleared the junction.',
      exampleVi: 'Xe khóa đuôi xác nhận thời điểm toàn bộ đoàn xe đã qua khỏi giao lộ.',
    },
    {
      word: 'Rolling Roadblock',
      ipa: '/ˈrəʊlɪŋ ˈrəʊdblɒk/',
      pos: 'noun',
      meaningVi: 'khóa làn di động ngăn xe vượt từ phía sau',
      exampleEn: 'Form a rolling roadblock across three lanes if a sedan tries to overtake.',
      exampleVi: 'Dàn đội hình khóa làn di động cả ba làn nếu có xe lạ tìm cách vượt.',
    },
    {
      word: 'Rear Buffer Zone',
      ipa: '/rɪər ˈbʌfər zəʊn/',
      pos: 'noun',
      meaningVi: 'vùng đệm an toàn phía sau đoàn xe',
      exampleEn: 'Hold a fifty-meter rear buffer zone from approaching civilian traffic.',
      exampleVi: 'Giữ vùng đệm an toàn 50 mét với dòng xe dân sự đang tiến từ phía sau.',
    },
    {
      word: 'Lane Cutoff',
      ipa: '/leɪn ˈkʌtɒf/',
      pos: 'noun',
      meaningVi: 'kỹ thuật chặn cắt làn không cho áp sát',
      exampleEn: 'Tail executed a controlled lane cutoff until the VIP doors closed.',
      exampleVi: 'Xe khóa đuôi thực hiện chặn cắt làn có kiểm soát tới khi cửa xe VIP đóng kín.',
    },
  ],
};

export const FORMATION_SPACING_GUIDES: Record<MotorcadeFormationId, FormationSpacingGuide[]> = {
  standard: [
    { x1: 392, y1: 38, x2: 392, y2: 120, label: '50–100 m', orientation: 'vertical', color: '#38BDF8' },
    { x1: 288, y1: 120, x2: 288, y2: 168, label: '6–8 m', orientation: 'vertical', color: '#94A3B8' },
    { x1: 392, y1: 168, x2: 392, y2: 218, label: '5–6 m', orientation: 'vertical', color: '#38BDF8' },
    { x1: 288, y1: 218, x2: 288, y2: 266, label: '3–5 m', orientation: 'vertical', color: '#FF9A3C' },
  ],
  high_risk: [
    { x1: 222, y1: 190, x2: 320, y2: 190, label: '2–3 m', orientation: 'horizontal', color: '#FF9A3C' },
    { x1: 360, y1: 190, x2: 458, y2: 190, label: '2–3 m', orientation: 'horizontal', color: '#FB7185' },
    { x1: 400, y1: 66, x2: 400, y2: 120, label: '8–10 m', orientation: 'vertical', color: '#94A3B8' },
    { x1: 400, y1: 190, x2: 400, y2: 270, label: '4–6 m', orientation: 'vertical', color: '#38BDF8' },
  ],
  roadblock: [
    { x1: 398, y1: 52, x2: 398, y2: 112, label: 'Thoát nhanh', orientation: 'vertical', color: '#38BDF8' },
    { x1: 288, y1: 112, x2: 288, y2: 164, label: '3–4 m', orientation: 'vertical', color: '#FF9A3C' },
    { x1: 200, y1: 194, x2: 480, y2: 194, label: 'Khóa kín 3 làn', orientation: 'horizontal', color: '#FB7185' },
  ],
  curbside: [
    { x1: 482, y1: 178, x2: 522, y2: 178, label: '0.5–1 m', orientation: 'horizontal', color: '#FDE047' },
    { x1: 500, y1: 66, x2: 500, y2: 178, label: '8–10 m', orientation: 'vertical', color: '#38BDF8' },
  ],
};
