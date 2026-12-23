# Pocket Teleprompter

[![GitHub Pages](https://github.com/ttomohisa/htmlapps-pocket-teleprompter/actions/workflows/deploy-pages.yml/badge.svg)](https://github.com/ttomohisa/htmlapps-pocket-teleprompter/actions/workflows/deploy-pages.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![Single HTML](https://img.shields.io/badge/distribution-single%20HTML-16624F)](https://ttomohisa.github.io/htmlapps-pocket-teleprompter/)

[English README](README.md)

動画撮影やスピーチの原稿を大きく表示し、自動でスクロールします。登録やインストールは必要ありません。

## 🚀 デモ

### [GitHub PagesでPocket Teleprompterを開く](https://ttomohisa.github.io/htmlapps-pocket-teleprompter/)

最初のHTMLを読み込んだ後、原稿編集・スクロール・保存・左右反転・時間計算などは端末内で処理されます。入力した原稿をアプリがサーバーへ送信することはありません。

[![Pocket Teleprompterの画面](assets/screenshot.png)](https://ttomohisa.github.io/htmlapps-pocket-teleprompter/)

[スマホの原稿画面](assets/screenshot-mobile-editor.png) · [一時停止中の読み位置](assets/screenshot-mobile.png)

## 主な機能

- スマートフォン向けのシンプルな本番画面
- 0.5×〜2.0×の自動スクロール
- **30秒〜20分でスクロールを終える「目標時間」モード**
- ハーフミラー式テレプロンプター向け左右反転
- 文字サイズ変更、左揃え・中央揃え
- カメラ付近へ視線を保ちやすいガイド線
- 3秒カウントダウン
- 中央タップで停止・再開
- 一時停止中の「読み位置」で、経過時間を残したまま好きな位置から練習
- 左端・右端タップで速度調整
- 経過時間、残り時間目安、進捗表示
- 対応環境で画面スリープ防止・全画面表示
- LocalStorageが使える場合は原稿と設定を自動保存
- 端末内のUTF-8 `.txt`を開く・名前を付けて保存
- 日本語・英語切り替え
- 外部ライブラリ・ランタイム通信なし

## すぐに使う

1. Web版または `dist/index.html` を開きます。
2. 原稿を貼り付けるか、**.txtを開く**で読み込みます。
3. 必要に応じて速度・目標時間・文字サイズなどを調整します。
4. **テレプロンプターを開始** を押します。
5. 中央をタップすると停止・再開、左右の端をタップすると速度を調整できます。

スマートフォンでは設定をスクロールしても開始ボタンを使えます。「使い方と注意事項」の末尾にアプリ情報（バージョン、MITライセンス、ビルドUTC）を掲載しています。

基本機能は `file://` で直接開いた場合でも利用できます。画面スリープ防止や全画面表示はブラウザー・開き方によって利用できない場合があります。

## 原稿ファイル

**.txtを開く**は1 MiB（1,048,576バイト）までのUTF-8テキスト（BOMあり・なし）に対応します。現在の原稿と異なる場合は置き換える前に確認します。キャンセル、不正な文字コード、バイナリ、空のファイルでは現在の原稿を変更しません。改行コードはLFへ統一され、日本語・絵文字・段落・HTMLのような文字列も文字として保持されます。

原稿欄の下にある**テキストを保存**を開くと、ファイル名の入力欄と**.txtを保存**ボタンが表示されます。UTF-8でダウンロードし、ファイル名に使用できない文字は置き換えます。初期名は読み込んだファイル名、または `pocket-teleprompter.txt` です。ファイルは外部へ送信されず、LocalStorageが使えない環境でも読み込み・保存できます。

## 目標時間モード

目標時間は30秒〜20分の範囲で設定できます。

スクロール速度を感覚で決める代わりに、「この原稿を **3:00** で最後まで表示する」のように時間を指定できます。

画面上で実際に描画された原稿の長さからスクロール速度を計算するため、スピーチや動画の尺を意識した練習に使えます。

実際の話し方や間をマイクで測定する機能ではありません。

## 途中から練習する

一時停止すると表示される**読み位置**を0〜100%の範囲で動かせます。移動後も停止したままで、再生中の経過時間は保持されます。目標時間モードでは、スライダーや手動スクロールで移動すると、残り目標時間（最短5秒）に合わせて速度を再計算します。画面サイズ変更時も進捗を戻してから速度を再計算します。速度モードの倍率は変わりません。

100%で終了します。**最初から**で位置と経過時間をリセットでき、原稿画面に戻って再度開いた場合も最初から始まります。読み位置は保存されません。起動中・カウントダウン中・再生中は操作できません。スライダーにフォーカスがあるときは矢印・Home・Endキーで位置を調整でき、入力欄の操作や文字変換中は読み上げ用ショートカットが動作しません。

## キーボード操作

| キー | 操作 |
| --- | --- |
| `Space` | 停止 / 再開 |
| `←` / `→` | 遅く / 速く |
| `R` | 最初から |
| `F` | 全画面表示を試す |
| `Esc` | ブラウザーの全画面処理中でなければ原稿画面へ戻る |

## GitHub Pagesで公開する

1. リポジトリ名を `htmlapps-pocket-teleprompter` としてGitHubへプッシュします。
2. **Settings → Pages → Build and deployment → Source** で **GitHub Actions** を選択します。
3. `main` へプッシュするか、Actionsからデプロイワークフローを手動実行します。
4. `https://ttomohisa.github.io/htmlapps-pocket-teleprompter/` で公開されます。

## GitHub Release

新しいバージョンを`main`へマージすると、リリース用のワークフローがビルドを検査し、`app.config.json`のバージョンでタグを作成して、通常版と自己展開版のHTMLをGitHub Releaseへ登録します。mainのバージョンが上がった場合だけ公開し、そのコミットをタグで指すことと、アップロードした2ファイルのハッシュを確認します。配布ファイル名は `index.html` と `index.self-extract.html` です（表示ラベルにはバージョンが付きます）。既存タグは移動せず、成功済みのリリースは変更しません。

## 開発とビルド

```text
.
├─ src/index.template.html
├─ app.config.json
├─ dependencies.json
├─ build-standalone.bat
├─ build-standalone.ps1
├─ scripts/
└─ dist/
   ├─ index.html
   └─ index.self-extract.html
```

Windowsでは次を実行します。

```bat
build-standalone.bat
```

Node.js 24を用意して `powershell.exe -NoLogo -NoProfile -ExecutionPolicy Bypass -File .\scripts\check-repository.ps1` を実行すると、両配布形式の生成・検証とNodeテストをまとめて行えます。

外部ランタイム依存ライブラリはありません。

## プライバシー

- 原稿をアプリが外部へアップロードすることはありません。
- 原稿と設定はLocalStorageが利用できる場合のみ端末内へ保存されます。
- CSPに `connect-src 'none'` を設定しています。
- 解析・テレメトリ・外部フォント・CDN・カメラ・マイク・位置情報を利用しません。

共有端末では利用後に原稿を消去するか、ブラウザーのサイトデータを削除してください。原稿を消去しても読み上げ設定は残ります。

## 制限事項

- Screen Wake LockとFullscreen APIはブラウザーや開き方によって利用できないことがあります。
- 目標時間はスクロール終了時間の目安であり、実際の話速を測定するものではありません。
- 非常に長い原稿ではブラウザーのメモリ使用量が増えます。
- プライベートブラウジング等ではLocalStorageが利用できない、または消去される場合があります。

## ライセンス

Copyright © 2026 ttomohisa

このプロジェクトは [MIT License](LICENSE) で公開されています。
