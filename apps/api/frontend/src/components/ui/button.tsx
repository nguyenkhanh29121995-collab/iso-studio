import * as React from 'react';
import {Slot} from '@radix-ui/react-slot';
import {cva,type VariantProps} from 'class-variance-authority';
import {clsx} from 'clsx';
const styles=cva('inline-flex items-center justify-center gap-2 rounded-lg text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 disabled:pointer-events-none disabled:opacity-50',{variants:{variant:{default:'bg-violet-500 text-white hover:bg-violet-400',secondary:'bg-white/7 text-slate-200 hover:bg-white/12 border border-white/10',ghost:'text-slate-400 hover:text-white hover:bg-white/7'},size:{default:'h-9 px-4',icon:'h-9 w-9',sm:'h-8 px-3'}},defaultVariants:{variant:'secondary',size:'default'}});
export function Button({asChild=false,variant,size,className,...props}:React.ComponentProps<'button'>&VariantProps<typeof styles>&{asChild?:boolean}){const Comp=asChild?Slot:'button';return <Comp className={clsx(styles({variant,size}),className)} {...props}/>}
