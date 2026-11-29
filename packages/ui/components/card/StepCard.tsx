const StepCard: React.FC<{ children: React.ReactNode }> = (props) => {
  return (
    <div className="surface-card sm:border-default bg-default mt-10 border p-5 sm:rounded-2xl sm:p-8">
      {props.children}
    </div>
  );
};

export { StepCard };
