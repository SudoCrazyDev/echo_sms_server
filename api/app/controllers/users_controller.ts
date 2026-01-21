import type { HttpContext } from '@adonisjs/core/http'
import User from '#models/user'

export default class UsersController {
  async index() {
    return User.all()
  }

  async show({ params }: HttpContext) {
    return User.findOrFail(params.id)
  }

  async store({ request, response }: HttpContext) {
    const payload = this.getPayload(request)
    const user = await User.create(payload)
    return response.created(user)
  }

  async update({ params, request }: HttpContext) {
    const user = await User.findOrFail(params.id)
    const payload = this.getPayload(request)
    user.merge(payload)
    await user.save()
    return user
  }

  async destroy({ params, response }: HttpContext) {
    const user = await User.findOrFail(params.id)
    await user.delete()
    return response.noContent()
  }

  private getPayload(request: HttpContext['request']) {
    const payload = request.only(['firstName', 'lastName', 'email', 'password'])
    return Object.fromEntries(
      Object.entries(payload).filter(([, value]) => value !== undefined)
    )
  }
}
