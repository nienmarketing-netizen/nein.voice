export interface ScriptSection {
  id: number;
  code: string;
  title: string;
  durationLabel: string;
  toneSummary: string;
  guidance: string;
  paragraphs: string[];
}

export const RECORDING_SCRIPT_SECTIONS: ScriptSection[] = [
  {
    id: 1,
    code: 'PHẦN 01',
    title: 'GIỌNG TỰ NHIÊN — TRÒ CHUYỆN HẰNG NGÀY',
    durationLabel: '~2,5 phút',
    toneSummary: 'Tốc độ: Vừa phải · Cao độ: Tự nhiên · Nhịp thở: Thả lỏng',
    guidance:
      'Giữ giọng nói chuyện bình thường như đang ngồi cà phê chia sẻ với một người bạn thân. Tốc độ vừa phải, thả lỏng cổ họng, nghỉ nhẹ ở dấu phẩy và nghỉ rõ nửa giây sau mỗi dấu chấm.',
    paragraphs: [
      'Chào bạn, rất vui được gặp lại bạn trong buổi chia sẻ ngày hôm nay. Thật ra, trước khi bắt đầu chủ đề chính, mình muốn hỏi bạn một câu nhỏ thôi. Tuần vừa rồi của bạn trôi qua như thế nào, có nhẹ nhàng và trọn vẹn như những gì bạn mong đợi không?',
      'Nhiều người thường nghĩ rằng, để tạo ra một bước ngoặt lớn trong công việc hay cuộc sống, chúng ta buộc phải làm một điều gì đó thật hoành tráng. Nhưng sau nhiều năm quan sát và tự trải nghiệm, mình nhận ra điều ngược lại hoàn toàn. Phần lớn những thay đổi bền vững nhất lại bắt đầu từ những quyết định rất nhỏ, được lặp đi lặp lại đều đặn mỗi buổi sáng.',
      'Ví dụ đơn giản nhé, chỉ cần bạn dành ra mười lăm phút đầu ngày để sắp xếp lại ba đầu việc quan trọng nhất, thay vì vội vàng mở điện thoại lướt tin nhắn và mạng xã hội, thì cả tám tiếng làm việc phía sau đã khác đi rất nhiều rồi. Bạn sẽ thấy tâm trí mình sáng rõ hơn, bớt bị cuốn theo những việc gấp nhưng không thật sự quan trọng.',
      'Hôm nay, mình sẽ không nói những lý thuyết xa vời hay sách vở đâu. Tất cả những gì mình sắp chia sẻ đều là kinh nghiệm thực chiến, dễ áp dụng ngay lập tức, để bạn có thể tự kiểm chứng kết quả ngay trong tuần này nha.',
    ],
  },
  {
    id: 2,
    code: 'PHẦN 02',
    title: 'GIỌNG TRẦM LẮNG — KỂ CHUYỆN & TÂM SỰ SÂU',
    durationLabel: '~2,5 phút',
    toneSummary: 'Tốc độ: Chậm hơn 10% · Cao độ: Ấm & dày · Nhịp thở: Sâu, lắng đọng',
    guidance:
      'Chậm lại khoảng 10%, hạ nhẹ tông giọng xuống ấm và dày hơn. Ở những dấu phẩy dài, hãy hít thở nhẹ nhàng, tạo cảm giác lắng đọng và đồng cảm.',
    paragraphs: [
      'Có bao giờ bạn ngồi một mình vào cuối ngày, khi ngoài kia đường phố đã bắt đầu thưa dần ánh đèn, nhìn lại danh sách công việc dài dằng dặc, rồi tự hỏi, rốt cuộc mình đang chạy nhanh như vậy để đi về đâu không?',
      'Thật ra, hồi trước mình cũng từng trải qua quãng thời gian y hệt như vậy đó. Mình cứ nghĩ, chỉ cần cố gắng thêm một chút, thức khuya thêm một chút, nhận thêm vài dự án nữa, thì rồi mọi thứ sẽ tự khắc ổn thôi. Nhưng sau một thời gian dài làm việc không biết nghỉ, cơ thể bắt đầu lên tiếng, còn tinh thần thì cứ cạn kiệt dần mà chẳng rõ nguyên nhân.',
      'Buổi tối hôm ấy, khi ngồi bên khung cửa sổ nghe tiếng mưa rơi lách tách ngoài hiên, mình mới chợt nhận ra một sự thật rất bình dị. Hóa ra, chúng ta không mệt vì làm việc quá nhiều, mà chúng ta mệt vì làm quá nhiều thứ không đúng với điều trái tim mình thực sự coi trọng.',
      'Nên nếu tối nay bạn đang cảm thấy chông chênh, đừng vội tự trách bản thân mình yếu đuối nhé. Hãy cho phép mình dừng lại một nhịp, pha một ly trà ấm, hít một hơi thật sâu, và lắng nghe xem điều gì mới thực sự xứng đáng để bạn dành thời gian và năng lượng trong chặng đường sắp tới.',
    ],
  },
  {
    id: 3,
    code: 'PHẦN 03',
    title: 'GIỌNG NĂNG LƯỢNG — NHẤN NHÁ, THUYẾT PHỤC & KÊU GỌI HÀNH ĐỘNG',
    durationLabel: '~2 phút',
    toneSummary: 'Tốc độ: Nhanh hơn 5% · Cao độ: Sáng, rõ chữ · Nhịp thở: Dứt khoát',
    guidance:
      'Tăng nhẹ tốc độ khoảng 5%, giọng sáng, rõ chữ, mỉm cười nhẹ khi nói. Nhấn mạnh dứt khoát vào các từ khóa trọng tâm và nâng cao độ ở cuối câu hỏi/câu cảm thán.',
    paragraphs: [
      'Bạn đã bao giờ tự hỏi, vì sao có những người làm việc chỉ sáu tiếng mỗi ngày nhưng kết quả lại gấp ba lần người khác chưa? Bí mật không nằm ở việc họ thông minh hơn hay có nhiều thời gian hơn đâu!',
      'Điều quyết định chất lượng công việc của bạn không phải là bạn bận rộn đến mức nào, mà là bạn có đủ dũng khí để loại bỏ những việc rườm rà và tập trung toàn lực vào đúng đòn bẩy quan trọng nhất hay không!',
      'Hãy thử tưởng tượng nhé: thay vì mất cả buổi chiều ngồi quay đi quay lại một đoạn giới thiệu chỉ vì đọc vấp vài chữ, giờ đây bạn chỉ cần gõ kịch bản, bấm nút, và chỉ sau hai phút đã có ngay bản thu hoàn chỉnh bằng chính chất giọng thương hiệu của mình!',
      'Đừng chần chừ đợi đến khi mọi thứ hoàn hảo mới bắt đầu. Cơ hội không chờ những người chỉ đứng ngoài quan sát. Hãy hành động ngay hôm nay, kiểm chứng từng bước nhỏ, và bạn sẽ bất ngờ với tốc độ tăng trưởng của chính mình trong ba mươi ngày tới!',
    ],
  },
  {
    id: 4,
    code: 'PHẦN 04',
    title: 'GIỌNG GIẢNG DẠY — RÕ RÀNG, CHUẨN XÁC VỚI SỐ LIỆU & THUẬT NGỮ',
    durationLabel: '~2,5 phút',
    toneSummary: 'Tốc độ: Ổn định · Cao độ: Rành mạch · Nhịp thở: Đều, tròn vành rõ chữ',
    guidance:
      'Đọc rành mạch, tốc độ ổn định, phát âm tròn vành rõ chữ đặc biệt ở các con số, ngày tháng, phần trăm và các từ tiếng Anh quen thuộc theo đúng cách bạn hay đọc tự nhiên ngoài đời.',
    paragraphs: [
      'Bước đầu tiên trong quy trình xây dựng hệ thống nội dung tự động là xác định rõ ba chỉ số cốt lõi: tỷ lệ giữ chân người xem trong ba giây đầu, tỷ lệ chuyển đổi trên trang bán hàng, và chi phí trung bình cho mỗi khách hàng mới.',
      'Theo thống kê nội bộ trong quý tư năm hai nghìn không trăm hai mươi sáu, những video có chất lượng âm thanh sạch, nhịp ngắt nghỉ hợp lý đã giúp tăng thời gian xem trung bình thêm bốn mươi hai phẩy năm phần trăm, đồng thời giảm gần ba mươi phần trăm chi phí quảng cáo trên cả Facebook và Google.',
      'Hãy chú ý mốc thời gian cụ thể như sau: từ ngày mười lăm tháng mười hai đến hết ngày ba mươi mốt tháng một, đội ngũ cần hoàn thiện mười hai bài giảng cơ bản, hai mươi bốn video ngắn và năm bộ tài liệu hướng dẫn dạng PDF. Mức ngân sách dự kiến dao động từ năm triệu đến mười lăm triệu đồng mỗi tháng, tùy theo quy mô chiến dịch.',
      'Ngoài ra, khi vận hành thực tế, bạn sẽ thường xuyên gặp các thuật ngữ như marketing, content, podcast, deadline, checklist, workflow, feedback, KPI, ROI, AI và automation. Việc phát âm tự nhiên, liền mạch những cụm từ này sẽ giúp bài thuyết trình chuyên nghiệp và dễ nghe hơn rất nhiều.',
    ],
  },
  {
    id: 5,
    code: 'PHẦN 05',
    title: 'CÂN BẰNG ÂM VỊ, 6 THANH ĐIỆU & PHỤ ÂM TIẾNG VIỆT',
    durationLabel: '~2 phút',
    toneSummary: 'Tốc độ: Vừa phải · Cao độ: Chuẩn 6 thanh · Nhịp thở: Tự nhiên vùng miền',
    guidance:
      'Giữ giọng tự nhiên thoải mái, đọc rõ từng cặp phụ âm dễ lẫn (tr/ch, s/x, r/d/gi, l/n) và giữ đúng cao độ dấu hỏi, dấu ngã, dấu nặng theo đúng chất giọng vùng miền của bạn (không cần cố đổi sang giọng vùng miền khác).',
    paragraphs: [
      'Sáng sớm mùa thu, sương trắng giăng nhẹ trên những sườn đồi xanh mướt, dòng suối trong veo róc rách chảy qua mấy phiến đá rêu phong. Xa xa, tiếng chuông chùa trầm bổng ngân vang giữa không gian yên tĩnh, làm lòng người chợt thấy dịu dàng và thư thái lạ thường.',
      'Trong căn phòng nhỏ gọn gàng, chiếc đồng hồ quả lắc vẫn đều đặn tích tắc điểm từng nhịp thời gian. Trên bàn gỗ nâu, quyển sổ tay cũ mở sẵn bên cạnh chiếc bút máy và tách cà phê đen còn nghi ngút khói. Những ghi chú ngắn gọn về kế hoạch tuần mới được viết nắn nót, rõ ràng từng gạch đầu dòng.',
      'Người làm nghề sáng tạo giỏi luôn biết cách lắng nghe trước khi lên tiếng, suy ngẫm thật kỹ trước khi đưa ra quyết định, và giữ vững sự kiên nhẫn ngay cả khi kết quả chưa đến lập tức. Chậm rãi nhưng chắc chắn, rõ ràng nhưng không cứng nhắc, kỷ luật nhưng vẫn giữ được nét mềm mại linh hoạt.',
      'Cứ bền bỉ rèn luyện từng chút một như thế, kỹ năng của bạn sẽ dần trở nên sắc bén, vững vàng và đáng tin cậy trong mắt mọi đối tác cũng như khách hàng.',
    ],
  },
  {
    id: 6,
    code: 'PHẦN 06',
    title: 'ĐỐI THOẠI KHẨU NGỮ, CÂU HỎI & ĐOẠN LIỀN HƠI',
    durationLabel: '~1,5 phút',
    toneSummary: 'Tốc độ: Linh hoạt · Cao độ: Thân thiện · Nhịp thở: Khẩu ngữ tự nhiên',
    guidance:
      'Thả lỏng hoàn toàn như đang nói chuyện trực tiếp trước ống kính TikTok/YouTube, giữ nguyên các từ đệm thân thiện cuối câu (nha, nè, đó, à, nhé).',
    paragraphs: [
      'Ơ, khoan đã nào! Bạn có chắc là mình đã hiểu đúng chỗ này chưa đó? Nghe thì tưởng đơn giản vậy thôi, chứ lúc bắt tay vào làm thật mới thấy có biết bao nhiêu chi tiết nhỏ dễ bị bỏ sót luôn á.',
      'Mình lấy ví dụ nha: cùng một kịch bản bán hàng dài khoảng hai trăm chữ, nhưng chỉ cần bạn đổi cách mở đầu bằng một câu hỏi đánh trúng tâm lý, rồi dừng lại đúng một nhịp trước khi đưa ra giải pháp, là cảm giác của người nghe đã hoàn toàn khác biệt rồi, đúng không nè?',
      'Thôi thì trăm nghe không bằng một thấy, mà trăm thấy cũng không bằng tự tay mình trải nghiệm một lần. Cảm ơn bạn đã đồng hành và lắng nghe trọn vẹn từ đầu tới giờ. Chúc bạn luôn giữ được sự bình an, tỉnh táo và thật nhiều năng lượng tích cực cho hành trình phía trước nhé!',
    ],
  },
];
