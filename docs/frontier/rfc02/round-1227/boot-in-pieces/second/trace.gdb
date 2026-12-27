# Priority queries mark the registration pass and a positive control.
set debuginfod enabled off
set auto-load off
set pagination off
set disable-randomization off
handle SIGSEGV nostop noprint pass
handle SIGUSR2 nostop noprint pass
set print thread-events off
set environment DOCS_TRIAL stock
tbreak main
commands
silent
end
run
break getpriority
commands
silent
end
continue
break ijl_macroexpand
commands
silent
set $expand=$expand+1
continue
end
break jl_call_scm_on_ast
commands
silent
set $ast=$ast+1
continue
end
break jl_ast_ctx_enter
commands
silent
set $ctx=$ctx+1
continue
end
break jl_module_next_counter
commands
silent
set $m=$m+1
continue
end
define reset_counts
  set $m=0
  set $start=(unsigned int)gs_ctr
  set $expand=0
  set $ast=0
  set $ctx=0
end
define counts
  printf "%s  jl_macroexpand=%d  jl_call_scm_on_ast=%d  jl_ast_ctx_enter=%d  gensyms=%d  module ids=%d\n", $arg0,$expand,$ast,$ctx,(unsigned int)gs_ctr-$start,$m
end
reset_counts
continue
counts "stock"
if $expand != 378 || $ast != 389 || $ctx != 389 || $m || (unsigned int)gs_ctr != $start
  quit 1
end
# Leave only the process-priority marker active for the next startup.
disable 3 4 5 6
continue
if $_exitcode != 0
  quit 1
end
set environment DOCS_TRIAL candidate
run
enable 3 4 5 6
reset_counts
continue
counts "candidate"
if $expand || $ast || $ctx || $m || (unsigned int)gs_ctr != $start
  quit 1
end
reset_counts
continue
counts "Pairs control"
if $expand != 1 || $ast != 1 || $ctx != 1
  quit 1
end
disable
continue
quit $_exitcode
