import { useState } from "react";
import { cn } from "@/shared/lib/utils";
import { brandImageUrl } from "@/shared/api/presentation";

/// LG3-C: below this width-to-height ratio a logo (a shield, a seal) reads small at the height of its band, so the application
/// name goes beside it in text. A wider one usually carries the name already.
const wideLogoRatio = 2;

/// The installation's logo, as the menu and the access pages show it, with the name beside it when the logo is not wide.
export function BrandLogo({ version, name, imageClassName, nameClassName }: {
  version: string; name: string; imageClassName?: string; nameClassName?: string;
}) {
  const [narrow, setNarrow] = useState(false);
  return <>
    <img
      src={brandImageUrl("logo", version)}
      alt=""
      className={cn("block w-auto shrink-0 object-contain object-left", imageClassName)}
      onLoad={event => {
        const { naturalWidth, naturalHeight } = event.currentTarget;
        setNarrow(naturalHeight > 0 && naturalWidth / naturalHeight < wideLogoRatio);
      }}
    />
    {narrow ? <strong className={cn("min-w-0 truncate font-semibold", nameClassName)}>{name}</strong> : null}
  </>;
}
