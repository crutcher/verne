1. The byte list must match the file. Check it with a verified reader and compare the displayed list.
2. AnTT checks the proof. Replay the terms with an independently verified kernel and native operations.
3. Rattle supplies generated types and checked dependencies. Rebuild from pinned sources and replay the links together.
4. The parser defines which bytes mean which expressions. Validate it against an independent syntax specification, including Unicode.
5. The lowerer defines the program we run. Prove that desugaring and lowering preserve a surface semantics.
6. The translator chooses instructions and installs methods. Prove a simulation for the supported IR and method declarations.
7. Julia and the exporter supply library code and data. Compile Base from its text and certify the serialized image.
8. A partial image may change dispatch. Prove that lookup and method choice agree with a complete image on every reached call.
9. The step function and judge define Julia here. Prove each primitive and dispatch rule against an independent language specification.
10. The host supplies inputs and accepts writes. Prove the stream adapter and state assumptions on the real host and scheduler.
