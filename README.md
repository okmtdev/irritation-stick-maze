# いらいらぼう めいろ 🏁

子供向けの「いらいら棒」風めいろゲームです。マウスやタッチ操作で迷路をクリアしましょう！

## ゲーム内容

- **4つのステージ**: かんたん / ふつう / むずかしい / えくすとら
- 壁に触れるとダメージ（ハート3つ制）
- お邪魔虫を避けて進もう
- リンゴを取るとハートが回復
- 各ステージ60秒以内にゴールしよう
- 「えくすとら」は「むずかしい」をクリアすると開放

## 開発

### 必要なもの

- Node.js（ビルドスクリプト用）
- Python 3（ローカル開発サーバー用、任意）

### ローカルで動かす

```bash
# 開発サーバーを起動（Python の簡易 HTTP サーバー）
npm run dev
# ブラウザで http://localhost:8080 を開く
```

または、`src/index.html` をブラウザで直接開いても動作します。

### ビルド

```bash
npm run build
```

`dist/index.html` に HTML/CSS/JS がすべてインライン化された単一ファイルが生成されます。

### ビルド結果のプレビュー

```bash
npm run preview
# ブラウザで http://localhost:8080 を開く
```

## Google Cloud Storage へのデプロイ

Cloud Storage の静的ウェブサイトホスティング機能を使ってインターネットに公開します。

### 前提条件

- [Google Cloud CLI (gcloud)](https://cloud.google.com/sdk/docs/install) がインストール済み
- Google Cloud プロジェクトが作成済み
- 課金が有効

### 手順

#### 1. gcloud の初期設定

```bash
# ログイン
gcloud auth login

# プロジェクトを設定（YOUR_PROJECT_ID を自分のプロジェクト ID に置き換え）
gcloud config set project YOUR_PROJECT_ID
```

#### 2. Cloud Storage バケットを作成

バケット名はグローバルで一意にする必要があります。独自ドメインを使う場合はドメイン名をバケット名にします。

```bash
# バケットを作成（BUCKET_NAME を任意の名前に置き換え）
gcloud storage buckets create gs://BUCKET_NAME \
  --location=asia-northeast1 \
  --uniform-bucket-level-access
```

#### 3. バケットを公開設定にする

```bash
# 全員に読み取り権限を付与
gcloud storage buckets add-iam-policy-binding gs://BUCKET_NAME \
  --member=allUsers \
  --role=roles/storage.objectViewer
```

#### 4. 静的ウェブサイト設定

```bash
# メインページとエラーページを設定
gcloud storage buckets update gs://BUCKET_NAME \
  --web-main-page-suffix=index.html \
  --web-error-page=index.html
```

#### 5. ビルド＆アップロード

```bash
# ビルド
npm run build

# dist の中身をアップロード
gcloud storage cp dist/index.html gs://BUCKET_NAME/
```

#### 6. 公開 URL の確認

以下の URL でアクセスできます：

```
https://storage.googleapis.com/BUCKET_NAME/index.html
```

### 更新時のデプロイ

コードを変更したら以下を実行するだけです：

```bash
npm run build
gcloud storage cp dist/index.html gs://BUCKET_NAME/
```

### カスタムドメインを使う場合（任意）

1. ドメインの所有権を確認
2. バケット名をドメイン名にして作成（例: `gs://game.example.com`）
3. DNS に CNAME レコードを追加（`c.storage.googleapis.com` を指す）
4. 詳細は [公式ドキュメント](https://cloud.google.com/storage/docs/hosting-static-website) を参照

### HTTPS を使う場合（推奨）

Cloud Storage 単体では独自ドメインの HTTPS に対応していないため、Cloud Load Balancer を使います：

```bash
# バックエンドバケットを作成
gcloud compute backend-buckets create maze-backend \
  --gcs-bucket-name=BUCKET_NAME

# URL マップを作成
gcloud compute url-maps create maze-url-map \
  --default-backend-bucket=maze-backend

# マネージド SSL 証明書を作成（YOUR_DOMAIN を置き換え）
gcloud compute ssl-certificates create maze-cert \
  --domains=YOUR_DOMAIN \
  --global

# HTTPS プロキシを作成
gcloud compute target-https-proxies create maze-https-proxy \
  --ssl-certificates=maze-cert \
  --url-map=maze-url-map

# フォワーディングルールを作成
gcloud compute forwarding-rules create maze-forwarding-rule \
  --global \
  --target-https-proxy=maze-https-proxy \
  --ports=443
```

### クリーンアップ（不要になったら）

```bash
# バケットの中身を削除してバケットも削除
gcloud storage rm -r gs://BUCKET_NAME
```

## ライセンス

MIT
