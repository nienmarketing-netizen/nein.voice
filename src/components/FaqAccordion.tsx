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
      'Hoàn toàn được. Phòng thu chạy trực tiếp trên trình duyệt web (Chrome, Safari, Edge) trên cả laptop thông thường lẫn máy tính bảng — toàn bộ sức mạnh xử lý nằm trên máy chủ GPU chuyên dụng. Khi bàn giao, bạn nhận kèm video hướng dẫn thao tác 5 phút: chỉ cần dán kịch bản và bấm xuất file.',
  },
  {
    question: 'Tôi chưa có micro chuyên dụng, thu bằng iPhone hoặc điện thoại được không?',
    answer:
      'Được và chất lượng đạt tới 9/10 nếu làm đúng 5 nguyên tắc thu âm chúng tôi gửi sau khi đăng ký (phòng kín tắt quạt, đặt điện thoại cách miệng 15–20cm hơi chếch góc 30°, đọc theo kịch bản 6 phân đoạn). Hoặc bạn có thể gửi 3–5 video cũ đã quay để đội ngũ tách lọc giọng.',
  },
  {
    question: 'Thời gian hoàn thiện và bàn giao mất bao lâu?',
    answer:
      'Trong vòng 24 giờ kể từ lúc bạn tải đủ file giọng nói lên hệ thống. Chúng tôi xử lý lọc nhiễu chuẩn phòng thu, huấn luyện mô hình LoRA riêng biệt trên VieNeu Engine và gửi 3 mẫu giọng đọc theo đúng kịch bản của bạn để kiểm duyệt trước khi bàn giao.',
  },
  {
    question: 'Sau khi mua có phát sinh phí thuê bao hàng tháng theo đô-la không?',
    answer:
      'Không có phí duy trì hàng tháng. Bạn chỉ thanh toán một lần duy nhất (1.490.000đ cho trọn gói, hoặc đặt cọc trước 490.000đ để nghe duyệt mẫu). Bạn sở hữu mô hình giọng chính chủ của mình lâu dài mà không phải trả 22$–99$/tháng như các nền tảng nước ngoài.',
  },
  {
    question: 'Dữ liệu giọng nói của tôi có được bảo mật tuyệt đối không?',
    answer:
      'Tuyệt đối bảo mật. File ghi âm của bạn được lưu trong thư mục Google Drive riêng biệt, chỉ dùng duy nhất để huấn luyện mô hình LoRA riêng cho chính bạn. Chúng tôi cam kết không chia sẻ, không bán lại, không dùng giọng của bạn cho bất kỳ bên thứ ba nào và chỉ nhận đơn khi có xác nhận giọng nói chính chủ.',
  },
  {
    question: 'Nếu nghe 3 mẫu duyệt xong tôi thấy chưa giống giọng mình thì sao?',
    answer:
      'Chúng tôi áp dụng chính sách Đảo Ngược Rủi Ro 100%: nếu bạn nghe 3 mẫu test và cảm thấy độ tự nhiên hoặc độ tương đồng chưa đạt kỳ vọng, chúng tôi tinh chỉnh lại miễn phí hoặc hoàn trả 100% số tiền bạn đã thanh toán trong vòng 24 giờ, không hỏi thêm lý do.',
  },
];

export function FaqAccordion() {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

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
