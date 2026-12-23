export interface ProcessStepItem {
  step: string;
  title: string;
  body: string;
}

interface ProcessStepsCarouselProps {
  steps: readonly ProcessStepItem[];
}

export function ProcessStepsCarousel({ steps }: ProcessStepsCarouselProps) {
  return (
    <div
      className="mt-8 grid grid-cols-1 md:grid-cols-3 gap-4 md:gap-6"
      data-testid="process-steps-grid"
    >
      {steps.map((item) => (
        <article
          key={item.step}
          className="bg-white border border-[#111111] p-6 sm:p-8 flex flex-col justify-between"
        >
          <div>
            <div className="type-stat text-[#111111]">{item.step}</div>
            <h3 className="mt-5 sm:mt-6 type-card-title text-[#111111]">
              {item.title}
            </h3>
            <p className="mt-3 type-body text-[#737373]">{item.body}</p>
          </div>
        </article>
      ))}
    </div>
  );
}
