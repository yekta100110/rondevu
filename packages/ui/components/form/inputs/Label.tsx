import classNames from "@rondevu/ui/classNames";

export function Label(props: JSX.IntrinsicElements["label"]) {
  const { className, ...restProps } = props;
  return (
    <label
      className={classNames("type-callout text-emphasis mb-2 block font-medium", className)}
      {...restProps}>
      {props.children}
    </label>
  );
}
