import { useState } from 'react';
import { ChevronDown } from 'lucide-react';

interface FaqItem {
  question: string;
  answer: string;
}

const FAQ_ITEMS: FaqItem[] = [
  {
    question:
      'Tôi không rành công nghệ, không có máy tính cấu hình mạnh có dùng được không?',
    answer:
      'Hoàn toàn được. Gói trọn đời 0đ phí tháng bao gồm quyền sử dụng Web Studio trực tiếp trên trình duyệt (Chrome, Safari, Edge) — không cần cài phần mềm, không đòi hỏi PC cấu hình mạnh — đáp ứng thoải mái nhu cầu sản xuất video/podcast cá nhân (Chính sách Sử dụng Hợp lý Fair Use đến khoảng 200–300 phút/tháng để bảo vệ tốc độ trải nghiệm chung). Với nhu cầu sản xuất công nghiệp tần suất rất lớn (đọc sách nói nhiều giờ mỗi ngày, vận hành hệ thống nhiều kênh), Studio sẽ bàn giao miễn phí Phòng Thu Đám Mây Độc Lập (tách riêng hoàn toàn khỏi máy chủ chung) để bạn xuất giọng không giới hạn 0đ trọn đời mà không làm chậm máy chủ chung. Khi bàn giao có kèm video hướng dẫn 5 phút dễ thao tác.',
  },
  {
    question: 'Tôi chưa có micro chuyên dụng, thu bằng iPhone hoặc điện thoại được không?',
    answer:
      'Được và chất lượng đạt tới 9/10 nếu làm đúng 5 nguyên tắc thu âm chúng tôi gửi sau khi đăng ký (phòng kín tắt quạt, đặt điện thoại cách miệng 15–20cm hơi chếch góc 30°, đọc theo kịch bản 6 phân đoạn). Hoặc bạn có thể gửi 3–5 video cũ đã quay để đội ngũ tách lọc giọng.',
  },
  {
    question: 'Thời gian hoàn thiện và bàn giao mất bao lâu?',
    answer:
      'Trong vòng 24 giờ kể từ lúc bạn tải đủ file giọng nói lên hệ thống. Chúng tôi xử lý lọc nhiễu chuẩn phòng thu, huấn luyện mô hình giọng riêng biệt trên hệ thống của NEIN // VOICE và gửi 3 mẫu giọng đọc theo đúng kịch bản của bạn để kiểm duyệt trước khi bàn giao.',
  },
  {
    question: 'Sau khi mua có phát sinh phí thuê bao hàng tháng theo đô-la không?',
    answer:
      'Hoàn toàn không có phí thuê bao hàng tháng. Trong khi gói có nhân bản giọng chuyên nghiệp của ElevenLabs (Creator) tốn 22$/tháng (~561.000đ/tháng, ~6,7 triệu/năm — chỉ gồm ~121 phút/tháng và ngưng đóng tiền là mất quyền dùng), với NEIN // VOICE bạn chỉ thanh toán 1 lần duy nhất 1.368.000đ (chưa tới 3 tháng phí ElevenLabs, hoặc đặt cọc 368.000đ duyệt mẫu trước) để sở hữu mô hình giọng chính chủ trọn đời. Bạn được dùng Web Studio trực tiếp trên trình duyệt theo Chính sách Sử dụng Hợp lý (Fair Use ~200–300 phút/tháng cho sản xuất video/podcast cá nhân); nếu cần sản xuất công nghiệp tần suất rất lớn (sách nói nhiều giờ mỗi ngày hoặc nhiều kênh), Studio bàn giao miễn phí Phòng Thu Đám Mây Độc Lập (tách riêng hoàn toàn khỏi máy chủ chung) để xuất không giới hạn 0đ trọn đời mà không ảnh hưởng tốc độ máy chủ chung.',
  },
  {
    question: 'Dữ liệu giọng nói của tôi có được bảo mật tuyệt đối không?',
    answer:
      'Tuyệt đối bảo mật. File ghi âm của bạn được lưu trong kho lưu trữ mã hóa riêng biệt của Studio, chỉ dùng duy nhất để huấn luyện mô hình giọng nói riêng cho chính bạn. Chúng tôi cam kết không chia sẻ, không bán lại, không dùng giọng của bạn cho bất kỳ bên thứ ba nào và chỉ nhận đơn khi có xác nhận giọng nói chính chủ.',
  },
  {
    question: 'Nếu nghe 3 mẫu duyệt xong tôi thấy chưa giống giọng mình thì sao?',
    answer:
      'Chúng tôi áp dụng chính sách Đảo Ngược Rủi Ro 100%: nếu bạn nghe 3 mẫu test và cảm thấy độ tự nhiên hoặc độ tương đồng chưa đạt kỳ vọng, chúng tôi tinh chỉnh lại miễn phí hoặc hoàn trả 100% số tiền bạn đã thanh toán trong vòng 24 giờ, không hỏi thêm lý do.',
  },
];

export function FaqAccordion() {
  const [openIndex, setOpenIndex] = useState<number | null>(null);

  return (
    <div className="divide-y divide-[#E5E5E5] border-y border-[#111111]">
      {FAQ_ITEMS.map((item, idx) => {
        const isOpen = openIndex === idx;
        return (
          <div key={item.question} className="bg-white">
            <button
              type="button"
              onClick={() => setOpenIndex(isOpen ? null : idx)}
              aria-expanded={isOpen}
              className="w-full flex items-center justify-between gap-6 py-5 text-left cursor-pointer group"
            >
              <span className="flex items-baseline gap-4 min-w-0">
                <span className="font-mono-tech text-xs text-[#737373] shrink-0">
                  {String(idx + 1).padStart(2, '0')}
                </span>
                <span className="text-base sm:text-lg font-semibold text-[#111111] group-hover:text-[#C81E1E] transition-colors">
                  {item.question}
                </span>
              </span>
              <ChevronDown
                className={`w-5 h-5 text-[#111111] shrink-0 transition-transform duration-200 ${
                  isOpen ? 'rotate-180 text-[#C81E1E]' : ''
                }`}
              />
            </button>
            {isOpen && (
              <div className="pb-6 pl-0 sm:pl-9 pr-4 text-[#737373] text-sm sm:text-base leading-relaxed">
                {item.answer}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
