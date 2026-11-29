import classNames from "@rondevu/ui/classNames";

interface TableProps {
  children: React.ReactNode;
}

interface DynamicWidth {
  widthClassNames?: string;
}

const Header = ({ children }: TableProps) => (
  <thead className="border-default border-b">
    <tr className="bg-default">{children}</tr>
  </thead>
);

const ColumnTitle = ({ children, widthClassNames }: TableProps & DynamicWidth) => (
  <th
    scope="col"
    className={classNames(
      "type-caption text-muted h-10 px-3.5 text-left font-medium",
      !widthClassNames ? "w-auto" : widthClassNames
    )}>
    {children}
  </th>
);

const Body = ({ children }: TableProps) => <tbody className="divide-default divide-y">{children}</tbody>;

const Row = ({ children }: TableProps) => (
  <tr className="transition-colors duration-150 hover:bg-foreground/[0.03]">{children}</tr>
);

const Cell = ({ children, widthClassNames }: TableProps & DynamicWidth) => (
  <td
    className={classNames(
      "type-callout text-emphasis relative px-3.5 py-2.5",
      !widthClassNames ? "w-auto" : widthClassNames
    )}>
    {children}
  </td>
);

export const Table = ({ children }: TableProps) => (
  <div className="surface-card bg-default border-default overflow-x-auto overflow-y-hidden rounded-2xl border">
    <table className="divide-default w-full divide-y">{children}</table>
  </div>
);

Table.Header = Header;
Table.ColumnTitle = ColumnTitle;
Table.Body = Body;
Table.Row = Row;
Table.Cell = Cell;
