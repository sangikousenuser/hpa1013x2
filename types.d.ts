// Safari 17.4 からの <input type="checkbox" switch>（iOS のスイッチの見た目になる）。React の型にまだないので足す
import "react";

declare module "react" {
  interface InputHTMLAttributes<T> {
    switch?: "";
  }
}
