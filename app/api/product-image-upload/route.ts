import { NextResponse } from 'next/server'

const REMOTE_UPLOAD_URL = 'https://sidhisrasoi.infokrat.in/kos_img_api/'

export async function POST(request: Request) {
  try {
    const incomingFormData = await request.formData()
    const image = incomingFormData.get('image')

    if (!(image instanceof File)) {
      return NextResponse.json({ success: false, message: 'Image file is required' }, { status: 400 })
    }

    const forwardedFormData = new FormData()
    forwardedFormData.append('image', image)

    const upstreamResponse = await fetch(REMOTE_UPLOAD_URL, {
      method: 'POST',
      body: forwardedFormData,
    })

    const responseText = await upstreamResponse.text()
    let payload: unknown = {}

    try {
      payload = responseText ? JSON.parse(responseText) : {}
    } catch {
      payload = {
        success: false,
        message: responseText || 'Image upload failed',
      }
    }

    return NextResponse.json(payload, { status: upstreamResponse.status })
  } catch (error) {
    return NextResponse.json(
      {
        success: false,
        message: error instanceof Error ? error.message : 'Image upload failed',
      },
      { status: 500 }
    )
  }
}
